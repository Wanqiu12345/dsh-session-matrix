/**
 * DSH Session Matrix — host half.
 *
 * Responsibility: read Session/Context facts through public DSH services and
 * serve them as one normalized JSON contract. The browser half never touches
 * DSH internals; it only consumes this contract.
 *
 * Boundaries (deliberate):
 *   - ContextAdapter  : `sessionQuery.observeSession()` + `sessionProjections`
 *     (`getProjections` on 0.3.0+, `snapshot` before) — never re-parses jsonl
 *   - SessionAdapter  : `sessionQuery.listSessions()` — never owns sessions
 *   - WorkspaceAdapter: `workspaceRegistry` — never duplicates project data
 *   - RiskEngine      : pure function over the normalized DTO
 *   - Store           : view preferences only, never conversation content
 *
 * Degradation: when a projection is absent (e.g. dsh-context not installed),
 * the affected fields are reported as unavailable instead of being invented.
 *
 * @module dsh-session-matrix
 */

/** Stable Cordis plugin name. */
export const name = 'dsh-session-matrix'

import { decompressFrames, splitUsageEvents, splitUsageText } from './usage-split.js'
import { COVERAGE, coverageLabel } from './holiday-calendar.js'

/**
 * Services required to answer anything at all. Optional capabilities
 * (`sessionProjections`, `workspaceRegistry`) are probed with `ctx.get()`
 * so the plugin still loads when they are missing.
 */
export const inject = ['webServer', 'sessionQuery', 'sessions', 'connection']

/** Always-registered projections: the panel has nothing without these. */
const BASE_KEYS = ['contextTimeline', 'contextActivity', 'title', 'sessionListMetadata', 'modelSelection']

/**
 * session id → `{ mtime, size, peak, off }`, rebuilt from the session logs.
 * Filled by `collect()` (budgeted) and read by `toDto()`, so a host without
 * time-bucketed projections can still price peak hours instead of guessing.
 */
const LOG_SPLITS = new Map()

/** Sentinel returned by raceTimeout() when the budget expires. */
const TIMED_OUT = Symbol('timed-out')

/**
 * Race a promise against a wall-clock budget, resolving the sentinel on expiry.
 *
 * Host services can wait indefinitely on a session handle (a half-closed log, a
 * competing lease). Awaiting such a promise unguarded used to wedge the whole
 * background job — `stats.reading` stayed true forever and no number ever
 * arrived. The caller treats the sentinel as "skip this one this round".
 * @param promise - work to bound.
 * @param ms - budget in milliseconds.
 * @returns the promise's value, or TIMED_OUT.
 */
function raceTimeout(promise, ms) {
  const budget = Math.max(1, Number(ms) || 4000)
  let timer = null
  const timeout = new Promise(resolve => {
    timer = setTimeout(() => resolve(TIMED_OUT), budget)
    // 不要让这个定时器把进程钉住（CLI 测试/退出时尤其明显）。
    if (typeof timer?.unref === 'function') timer.unref()
  })
  return Promise.race([promise, timeout]).finally(() => {
    // 结算即清：否则每次读取都留一个悬空定时器（一轮几十个）。
    if (timer) clearTimeout(timer)
  })
}
/**
 * npm 最新版本检查：打开面板时查一次，之后 6 小时一次。
 * 失败静默；DSH_SESSION_MATRIX_UPDATE_CHECK=off 可完全关闭。
 */
const VERSION_CACHE = { at: 0, latest: null, checkedAt: null }
const VERSION_TTL = 6 * 3600e3
const UPDATE_CHECK_DISABLED = () => String(process.env.DSH_SESSION_MATRIX_UPDATE_CHECK || '').toLowerCase() === 'off'
const semverParts = v => String(v || '').replace(/^v/, '').split('-')[0].split('.').map(n => Number(n) || 0)
function semverGreater(a, b) {
  const x = semverParts(a); const y = semverParts(b)
  for (let i = 0; i < 3; i += 1) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0)
  }
  return false
}
async function latestVersion(current) {
  // 测试钩子：只在显式设置环境变量时生效，正常安装永远不会走到
  const mock = process.env.DSH_SESSION_MATRIX_VERSION_MOCK
  if (mock) {
    return { current, latest: mock, updateAvailable: semverGreater(mock, current), checkedAt: Date.now(), mocked: true }
  }
  const now = Date.now()
  if (VERSION_CACHE.latest && now - VERSION_CACHE.at < VERSION_TTL) {
    return { current, latest: VERSION_CACHE.latest, updateAvailable: semverGreater(VERSION_CACHE.latest, current), checkedAt: VERSION_CACHE.checkedAt }
  }
  if (UPDATE_CHECK_DISABLED()) {
    return { current, latest: null, updateAvailable: null, checkedAt: null, disabled: true }
  }
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 4000)
    const res = await fetch('https://registry.npmjs.org/dsh-session-matrix/latest', {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    })
    clearTimeout(timer)
    if (!res.ok) throw new Error(`registry ${res.status}`)
    const body = await res.json()
    const latest = typeof body?.version === 'string' ? body.version : null
    if (latest) {
      VERSION_CACHE.at = now
      VERSION_CACHE.latest = latest
      VERSION_CACHE.checkedAt = now
    }
    return { current, latest, updateAvailable: latest ? semverGreater(latest, current) : null, checkedAt: now }
  } catch {
    return { current, latest: null, updateAvailable: null, checkedAt: null, failed: true }
  }
}
/** Latest dsh-context composition per session id, kept only for the
 * withProjections comparison channel. */
const PROJ_CURRENT = new Map()
/** Our own composition per session id, for the comparison channel. */
const COMP_PARTS = new Map()

/**
 * Projections that a trimmed Host profile may not register. They are requested
 * in the same snapshot for speed, and dropped on retry so one missing key does
 * not cost the panel every number it has.
 */
const OPTIONAL_KEYS = ['contextPressure', 'contextBreakdown', 'tokenUsage', 'sessionStats', 'agentPreset']

/**
 * DeepSeek 上下文硬盘缓存的保留窗口（天），用于「KV 缓存可能已过期」提示。
 * 官方口径只有区间：「缓存不再使用后会自动被清空，时间一般为几个小时到几天」，
 * 没有固定 TTL 也没有续期接口（api-docs.deepseek.com「上下文硬盘缓存」）。这里的
 * 天数取自社区实测/推理基础设施描述的量级：Agent 流量约 3 天、Chat 约 7 天，
 * 到点只是「提示可能已过期」，不是断言。
 */
const CACHE_RETENTION_DAYS = { chat: 7, agent: 3 }

/** Category breakdown read from `contextTimeline.current`. */
const PART_KEYS = ['system', 'tools', 'user', 'inject', 'skill', 'assistant', 'tool']

/** Every part except the fixed system prompt and tool definitions. */
const MESSAGE_KEYS = ['user', 'inject', 'skill', 'assistant', 'tool']

/** Number guard: anything that is not a finite number is "unknown". */
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null)
/** 新版宿主把 summary 投影包成 `{ ver, seq, val }`；旧版是裸值。 */
const unwrapCell = v => (v && typeof v === 'object' && 'val' in v ? v.val : v)
/** Number guard for samples that must be present to mean anything (0 = absent). */
const positive = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null)

/**
 * Bundled handoff prompts: one markdown file per protocol version.
 *
 * Kept out of the browser half on purpose. Changing the wording of a handoff
 * protocol is a content edit, not a code change, and the panel must never ship
 * a stale copy because the browser bundle was cached.
 */
const HANDOFF_VERSIONS = { v1: './handoff/v1.md' }
const HANDOFF_DEFAULT = 'v1'
/** Tokens the panel fills in before the text reaches the clipboard.
 *  0.21.0 起不再带 SESSION_TITLE：标题会变、不承载交接信息，还放大标题识别的误差。 */
const HANDOFF_PLACEHOLDERS = ['HANDOFF_ID', 'DATE']

/**
 * Billing constants, chosen to match dsh-context exactly so the two panels never
 * disagree about the same session:
 *   - models.dev lists DeepSeek's **off-peak** price; peak windows cost twice.
 *   - CNY is derived at `1 CNY = 0.15 USD`.
 */
const PEAK_FACTOR = 2
const CNY_PER_USD = 1 / 0.15

/**
 * DeepSeek's official price list, CNY per 1M tokens, **off-peak**.
 *
 * Source: platform.deepseek.com pricing page, checked 2026-11-17. Peak hours
 * (Beijing time, Mon–Fri 09:00–12:00 and 14:00–18:00, holidays excluded) bill at
 * exactly twice these numbers, which `PEAK_FACTOR` applies per bucket.
 *
 * `deepseek-flash` is the current id and serves V4.1-Flash; `deepseek-v4-flash`
 * is the **old name of the same model** (still accepted, routed to V4.1), so it
 * shares the price. `deepseek-v4-pro` bills separately and is not routed.
 */
const DEEPSEEK_CNY = {
  'deepseek-flash': { hit: 0.02, miss: 1, out: 4 },
  'deepseek-v4-flash': { hit: 0.02, miss: 1, out: 4 },
  'deepseek-v4.1-flash': { hit: 0.02, miss: 1, out: 4 },
  'deepseek-v4-pro': { hit: 0.15, miss: 4.5, out: 13.5 },
  'deepseek-chat': { hit: 0.02, miss: 1, out: 4 },
  'deepseek-reasoner': { hit: 0.02, miss: 1, out: 4 },
}

/**
 * Official CNY price for a DeepSeek model, or null for third-party routes.
 * @param provider - routing id from the timeline.
 * @param model - model id.
 * @returns `{ hit, miss, out }` or null.
 */
function deepseekCny(provider, model) {
  // 空 provider 按 DeepSeek 处理：request 头可能没写 config.provider，而本插件的
  // 计费主场景就是 DeepSeek。这里必须和 `costOfBuckets` 的 ×2 判断保持一致，
  // 否则会出现「倍率按 DeepSeek、价格却回落到 models.dev 美元价」的分裂。
  const prov = String(provider ?? '').trim().toLowerCase()
  if (prov !== '' && !prov.includes('deepseek')) return null
  return DEEPSEEK_CNY[String(model ?? '')] ?? null
}

/** `tokenUsage` is read in the same snapshot when the Host registers it. */
const USAGE_KEY = 'tokenUsage'

/**
 * Auto-compaction boundaries, taken from `dsh-compaction-basic` itself:
 *
 *   messageBudget = contextWindow − reservedCompletionTokens
 *   pressureBudget = messageBudget − policy.headroomTokens
 *
 * `headroomTokens` defaults to 4096 in the shipped policy, and
 * `reservedCompletionTokens` is the output reserved by one routed request —
 * the model's max output. An earlier version of this file used a 64K headroom
 * plus a 0.8× ceiling, which warned earlier than DSH actually compacts; that
 * was a guess, not a mirror.
 */
const COMPACT_HEADROOM = 4_096
/** Share of (window − output) kept verbatim after compaction (retainRatio). */
const COMPACT_RETAIN = 0.16

/** Defaults; the row config may override them later. */
const DEFAULTS = {
  cacheTtlMs: 45_000,
  /**
   * Projection reads are in-process and almost latency-free; the first paint
   * waits for all of them, so 4 parallel waves made a 50-session home take
   * ~1.3 s before anything rendered. 8 halves that without hammering the host.
   */
  coldConcurrency: 8,
  coldBudgetMs: 20_000,
  /**
   * Warning thresholds as a fraction of the **real** compaction point, not of
   * the window. A flat 70% would only warn after a 1M-window session with a
   * 393k output reservation had already compacted at 56%.
   */
  warnFactor: 0.8,
  criticalFactor: 0.92,
  /** Fetch models.dev list prices for the cost estimate. */
  prices: true,
  /**
   * Multiplier applied when usage has no peak/off-peak split (a host without
   * dsh-context). 1 = price everything at the off-peak rate, 1.5 = assume half
   * the usage happened in peak hours, 2 = all peak. Only affects the estimate.
   */
  peakFactor: 1,
  /**
   * Rebuild the peak/off split from session logs when the host exposes no
   * time-bucketed usage. Off = price everything at the off-peak rate.
   */
  peakFromLogs: true,
  /** Log files parsed per collect, most-recent/live first. */
  logBudget: 12,
  /**
   * Bytes of log parsed per collect. Real logs reach 13–20 MB after a few hundred
   * turns, and a count that only appears after many polls reads as "no data" —
   * 64 MB covers several large sessions in one round; unchanged sessions are
   * cached by revision, so this cost is paid once per change.
   */
  logBudgetBytes: 64 * 1024 * 1024,
  /**
   * Wall-clock budget for one background log round. Bytes are a poor proxy for
   * cost (two 20 MB logs can differ 5×), and the job runs next to the UI's own
   * polls, so it stops on time and leaves the rest for the next round.
   */
  logBudgetMs: 1400,
  /** One session-log read may not exceed this; a stuck handle must not wedge the round. */
  logReadTimeoutMs: 4000,
  /**
   * Hard per-file ceiling. The soft budget above is a target, not a promise: a
   * single file larger than it used to be read whole. Anything past this limit
   * is skipped and reported as incomplete instead of blowing up one poll.
   */
  logMaxFileBytes: 32 * 1024 * 1024,
  priceTtlMs: 24 * 60 * 60 * 1000,
}

/**
 * Where this session's history would actually be compressed.
 *
 * `dsh-compaction-basic` triggers at `floor(min(window × 0.8,
 * window − output − headroom))`; for a 1M window with a 393k output
 * reservation that is 56%, not 80%. Thresholds derived from the window alone
 * would therefore arrive after the fact.
 * @param window - context window in tokens.
 * @param output - max output reservation in tokens.
 * @returns `{ tokens, ratio, retain }` or null when the window is unknown.
 */
function compactPointOf(window, output) {
  if (!(window > 0)) return null
  const byBudget = window - (output ?? 0) - COMPACT_HEADROOM
  // A window smaller than the output reservation would yield a negative point;
  // treat it as "unknown" rather than reporting a nonsense percentage.
  if (!(byBudget > 0)) return null
  const tokens = Math.floor(byBudget)
  if (!(tokens > 0)) return null
  return {
    tokens,
    ratio: tokens / window,
    // How much history survives verbatim after a compaction run. The client
    // renders this number, so it is computed here rather than duplicated there.
    retain: Math.round(Math.max(0, window - (output ?? 0)) * COMPACT_RETAIN),
  }
}

/**
 * Classify one ratio into the three capacity levels.
 * @param ratio - used / capacity, or null when capacity is unknown.
 * @param point - this session's compaction point (or null).
 * @param cfg - thresholds as fractions of `point`.
 * @returns risk level.
 */
/**
 * Count compaction checkpoints in one session's event stream.
 *
 * Every compaction run persists a `user/message` whose source carries
 * `{ kind: 'compact-checkpoint', compactionId }` — manual /compact included
 * (its source also has `sourceCommandId`). Counting them is the only way to
 * know how many times a session's history has been rebuilt: the host exposes
 * no compaction projection, and `contextTimeline.requests` is a two-slot ring
 * buffer that only ever shows the most recent one.
 * @param events - persisted session events (or parsed log lines).
 * @returns `{ compactions, lastCompactionAt }` — zero when the stream has none.
 */
/** A summary younger than this is considered fresh; freshness demotes one level. */
const COMPACTION_FRESH_MS = 10 * 60_000

/**
 * Context composition from the session's own event stream — the fallback that
 * keeps the panel useful without dsh-context's projections.
 *
 * The estimator follows dsh-context's published heuristics: text blocks count
 * characters at 4 chars/token (ceil), non-text blocks through their JSON
 * serialization, plus a 4-token role overhead per message. Tools come from the
 * last request/header's schemas. The result is later anchored to the real
 * input usage, so estimator imprecision mostly cancels out.
 */
const CHARS_PER_TOKEN = 4
const ROLE_OVERHEAD = 4

function blocksChars(content) {
  if (typeof content === 'string') return content.length
  if (!Array.isArray(content)) return 0
  // 与 dsh-context 0.90.1 的 `O(content)` 对齐：text 块按 trim 后的长度，
  // 其它块按 JSON 长度，块与块之间补 2 个分隔符字符。之前少了 trim 和
  // 分隔符，多块消息会略微偏高/偏低。
  let chars = 0
  let seen = false
  for (const block of content) {
    let len = 0
    if (typeof block === 'string') len = block.length
    else if (block && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string') {
      len = block.text.trim().length
    } else {
      try {
        const json = JSON.stringify(block)
        if (typeof json === 'string') len = json.length
      } catch { /* unserializable block contributes nothing */ }
    }
    if (len === 0) continue
    if (seen) chars += 2
    chars += len
    seen = true
  }
  return chars
}

function estimateMessageTokens(content) {
  const chars = blocksChars(content)
  return chars > 0 ? Math.ceil(chars / CHARS_PER_TOKEN) + ROLE_OVERHEAD : 0
}

/**
 * Fold one session's events into the seven-part composition, and pull the
 * model window / output reservation from the request events.
 * @param events - parsed session events (any order; folded by type).
 * @returns `{ parts, total, contextWindow, maxOutputTokens }`.
 */
export function composeFromEvents(events) {
  const parts = { system: 0, tools: 0, user: 0, inject: 0, skill: 0, assistant: 0, tool: 0 }
  let toolsChars = null
  let contextWindow = null
  let maxOutputTokens = null
  for (const event of events) {
    if (!event?.type) continue
    const data = event.data ?? {}
    if (event.type === 'request/header') {
      const tools = data.header?.tools
      if (Array.isArray(tools) && tools.length) {
        // dsh-context 用整体 `JSON.stringify(tools)` + 4 角色开销；逐个
        // stringify 会少算数组里的逗号，也少 4，量级虽小但口径要一致。
        try {
          toolsChars = Math.ceil(JSON.stringify(tools).length / CHARS_PER_TOKEN) + ROLE_OVERHEAD
        } catch { /* 不可序列化的工具表按无处理 */ }
      }
      const max = Number(data.header?.config?.maxTokens)
      if (Number.isFinite(max) && max > 0) maxOutputTokens = max
      continue
    }
    if (event.type === 'request/context') {
      const window = Number(data.contextWindow)
      if (Number.isFinite(window) && window > 0) contextWindow = window
      continue
    }
    if (event.type === 'system/message') {
      const tokens = estimateMessageTokens(data.message?.content ?? data.content)
      if (tokens > 0) parts.system = tokens // the latest system prompt wins
      continue
    }
    let cat = null
    let content = null
    if (event.type === 'user/message') {
      // 与 dsh-context 的 `rr` + `Ee` 逐字对齐：skill 看 kind；其余只有
      // 「kind 非空且不是 user」或「带 form」才算注入，否则就是普通用户输入。
      // 少了 `kind !== 'user'` 会把普通用户消息算进「注入内容」，user 偏低。
      const source = data.source
      const kind = source?.kind
      if (kind === 'skill-invocation' || kind === 'skill-catalog') cat = 'skill'
      else if (source && ((typeof kind === 'string' && kind !== '' && kind !== 'user') || typeof source.form === 'string')) cat = 'inject'
      else cat = 'user'
      content = data.content
    } else if (event.type === 'developer/message') {
      cat = 'inject'
      content = data.message?.content ?? data.content
    } else if (event.type === 'assistant/message') {
      cat = 'assistant'
      content = data.message?.content ?? data.content
    } else if (event.type === 'tool/result') {
      cat = 'tool'
      content = data.message?.content ?? data.content
    } else {
      continue
    }
    parts[cat] += estimateMessageTokens(content)
  }
  if (toolsChars != null) parts.tools = toolsChars
  const total = PART_KEYS.reduce((n, k) => n + (parts[k] ?? 0), 0)
  return { parts, total, contextWindow, maxOutputTokens }
}

export function countCheckpoints(events) {
  let pruneCompactions = 0
  let lastCompactionAt = null
  // 全量压缩口径：一次成功的压缩事务 = 一条 `compaction/summary`。0.3.0 的
  // dsh-compaction-basic 在同步提交步里写 summary + 替换正文（checkpoint 用户
  // 消息），失败事务只写 `compaction/end`（带 error）不写 summary，所以数 summary
  // 天然排除失败尝试。社区同类插件（dsh-compaction-counter）用的也是这个口径，
  // 并明确「工具结果裁剪不是对话压缩」。
  //
  // 按 compactionId 去重：summary 与其 checkpoint 用户消息同 id，两类信号并存时
  // 只计一次（旧格式只有 checkpoint 时仍能计数）。prune 事件单独计数——一条
  // `compaction/prune` = 一条被裁剪的工具输出，不是一次压缩（真机数据里同一次
  // 裁剪会产生多条事件，合并计入会把「压缩次数」放大数倍）。
  const fullIds = new Set()
  let fullWithoutId = 0
  // 老日志（0.3.0 之前）的 checkpoint 消息没有 compactionId。混装日志里如果
  // 同时有 summary，未带 id 的 checkpoint 一定和某条 summary 成对——再数一次
  // 就是双计。所以：有 summary 的会话只信 summary，纯 checkpoint 的旧日志才
  // 逐条计数（旧格式一次压缩只有一条 checkpoint）。
  const hasSummary = events.some(event => event?.type === 'compaction/summary')
  for (const event of events) {
    const type = event?.type
    if (type === 'compaction/prune') {
      pruneCompactions += 1
      continue
    }
    let id = null
    if (type === 'compaction/summary') id = event.data?.compactionId
    else if (type === 'user/message' && event.data?.source?.kind === 'compact-checkpoint') {
      id = event.data.source.compactionId
    } else {
      continue
    }
    if (id != null && id !== '') fullIds.add(String(id))
    else if (type === 'compaction/summary' || !hasSummary) fullWithoutId += 1
    // lastCompactionAt 只认全量压缩：prune 不重建历史，「压缩后十分钟降级」的
    // 语义不能被一次工具裁剪触发。
    const time = Number(event.time)
    if (Number.isFinite(time)) lastCompactionAt = Math.max(lastCompactionAt ?? time, time)
  }
  return {
    compactions: fullIds.size + fullWithoutId,
    fullCompactions: fullIds.size + fullWithoutId,
    pruneCompactions,
    lastCompactionAt,
  }
}

/**
 * Occupancy decides WHEN compaction looms; the compaction count decides
 * WHETHER the session is worth handing off. Community consensus (Claude Code
 * ecosystem) is that two compactions in one session already mean the task was
 * scoped wrong, and every further pass stacks information loss on top.
 *
 * Matrix (docs/32 §3):
 *   0 compactions  — a fresh session first crossing the critical line is still
 *     fully usable: the history has never been rebuilt, so the alarm is
 *     demoted to warn and flagged as firstApproach instead of pushing a
 *     handoff the user does not need yet.
 *   1–2 compactions — critical occupancy escalates to a handoff suggestion.
 *   ≥3 compactions  — warn occupancy is already a handoff suggestion: history
 *     has been rebuilt repeatedly and detail loss is stacked.
 * A compaction in the last ten minutes leaves the freshest possible summary,
 * so the level is demoted one step regardless of the matrix.
 *
 * @param stats - `{ compactions, lastCompactionAt }` from the log pipeline;
 *   `compactions === null` means "not parsed yet" and keeps the old
 *   occupancy-only verdict rather than guessing.
 */
export function riskLevel(ratio, point, cfg, stats) {
  if (ratio == null) return 'unknown'
  let level
  if (!point) {
    level = ratio >= 0.85 ? 'crit' : ratio >= 0.7 ? 'warn' : 'ok'
  } else if (ratio >= point.ratio * cfg.criticalFactor) {
    level = 'crit'
  } else if (ratio >= point.ratio * cfg.warnFactor) {
    level = 'warn'
  } else {
    return 'ok'
  }

  const count = stats?.compactions
  const firstApproach = count === 0 && level === 'crit'
  if (firstApproach) level = 'warn'
  else if (typeof count === 'number' && count >= 3 && level === 'warn') level = 'crit'

  // A timestamp in the future (clock skew between machines) must not keep the
  // freshness exemption alive until the clock catches up.
  const sinceLast = stats?.lastCompactionAt != null ? Date.now() - stats.lastCompactionAt : null
  const fresh = sinceLast != null && sinceLast >= 0 && sinceLast < COMPACTION_FRESH_MS
  if (fresh) level = level === 'crit' ? 'warn' : level === 'warn' ? 'ok' : level
  return level
}

/**
 * Optimal-string-alignment distance, enough for "is this folder name a typo of
 * that workspace name" (a transposition counts as one edit).
 * @param a - lowercase token.
 * @param b - lowercase token.
 * @returns edit distance.
 */
function editDistance(a, b) {
  const m = a.length
  const n = b.length
  const d = Array.from({ length: m + 1 }, (_, i) => {
    const row = new Array(n + 1).fill(0)
    row[0] = i
    return row
  })
  for (let j = 0; j <= n; j += 1) d[0][j] = j
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
      }
    }
  }
  return d[m][n]
}

/** Normalize a filesystem path for comparison: forward slashes, no trailing
 *  separator, lowercase (Windows workspaces are case-insensitive). */
const normPath = value => String(value ?? '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()

/**
 * Token accounting for one session, from the provider's own counters.
 *
 * Preferred source is the core `tokenUsage` projection; when a Host does not
 * register it, the same four buckets are recoverable from
 * `contextActivity.days[*].cost`, which dsh-context fills from the same usage
 * events. Nothing is inferred from message counts.
 * @param values - projection values for one session.
 * @returns `{uncached, cacheRead, cacheWrite, output}` or null.
 */
function usageOf(values) {
  // The projection value arrives wrapped as `{ ver, seq, val }`; older hosts
  // hand over the bare object. Unwrap once, then read `totals`.
  const raw = values?.[USAGE_KEY]
  const unwrapped = raw && typeof raw === 'object' && 'val' in raw ? raw.val : raw
  const flat = unwrapped?.totals ?? unwrapped
  const num = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)
  if (flat && (typeof flat.cacheReadTokens === 'number' || typeof flat.uncachedInputTokens === 'number')) {
    const usage = {
      uncached: num(flat.uncachedInputTokens),
      cacheRead: num(flat.cacheReadTokens),
      cacheWrite: num(flat.cacheWriteTokens),
      output: num(flat.outputTokens),
    }
    return usage.uncached + usage.cacheRead + usage.cacheWrite + usage.output > 0 ? usage : null
  }

  const usage = { uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0 }
  for (const day of Object.values(values?.contextActivity?.days ?? {})) {
    for (const provider of Object.values(day?.cost ?? {})) {
      for (const model of Object.values(provider ?? {})) {
        for (const bucket of Object.values(model ?? {})) {
          usage.uncached += num(bucket?.uncached)
          usage.cacheRead += num(bucket?.cacheRead)
          usage.cacheWrite += num(bucket?.cacheWrite)
          usage.output += num(bucket?.output)
        }
      }
    }
  }
  return usage.uncached + usage.cacheRead + usage.cacheWrite + usage.output > 0 ? usage : null
}

/** Provider ids the DSH model catalogue uses, mapped onto models.dev ids. */
const PROVIDER_ALIAS = {
  'deepseek-official': 'deepseek',
  'deepseek-api': 'deepseek',
  'deepseek-platform': 'deepseek',
  'deepseek-account': 'deepseek',
}

/**
 * Normalize a provider id for price lookup.
 * @param provider - provider id from the session timeline.
 * @returns lowercase catalogue key.
 */
function normalizeProvider(provider) {
  const value = String(provider ?? '').toLowerCase()
  return PROVIDER_ALIAS[value] ?? value.replace(/-(official|api|platform|account|cloud)$/, '')
}

/**
 * Price book over models.dev's public catalogue.
 *
 * models.dev is the same source dsh-context prices against, and it is the only
 * public machine-readable list of per-model token prices. The request is
 * optional (config `prices: false` disables it), made at most once a day, and
 * cached under `storages/agent-workspace/` when the Host exposes a home path.
 * The directory keeps its pre-rename name on purpose: renaming it would orphan
 * the price table every existing install already has on disk.
 * @param ctx - Cordis context (for `dshHomePath`).
 * @param cfg - plugin config.
 * @param logger - host logger.
 * @returns `{ ready, ensure, lookup, info }`.
 */
function createPriceBook(ctx, cfg, logger) {
  const state = { book: null, at: 0, failed: false, inflight: null, source: 'models.dev' }

  /** @returns directory of the plugin's own storage, or null. */
  function storageDir() {
    try {
      const home = ctx.get?.('dshHomePath') ?? ctx.dshHomePath
      if (typeof home !== 'function') return null
      return home('storages', 'agent-workspace')
    } catch {
      return null
    }
  }

  /**
   * @param raw - parsed models.dev payload.
   * @returns lookup tables.
   */
  function index(raw) {
    const byProvider = new Map()
    const byModel = new Map()
    for (const [pid, prov] of Object.entries(raw ?? {})) {
      const models = prov?.models
      if (!models || typeof models !== 'object') continue
      const table = new Map()
      for (const [mid, model] of Object.entries(models)) {
        const cost = model?.cost
        if (!cost || typeof cost.input !== 'number') continue
        const price = {
          input: cost.input,
          output: typeof cost.output === 'number' ? cost.output : cost.input,
          cacheRead: typeof cost.cache_read === 'number' ? cost.cache_read : cost.input,
          cacheWrite: typeof cost.cache_write === 'number' ? cost.cache_write : cost.input,
        }
        table.set(mid, price)
        const seen = byModel.get(mid) ?? []
        seen.push({ provider: pid, price })
        byModel.set(mid, seen)
      }
      if (table.size) byProvider.set(pid, table)
    }
    return { byProvider, byModel }
  }

  async function load() {
    const dir = storageDir()
    let raw = null
    if (dir) {
      try {
        const fs = await import('node:fs/promises')
        const path = `${dir}/prices.json`
        const stat = await fs.stat(path)
        if (Date.now() - stat.mtimeMs < cfg.priceTtlMs) {
          raw = JSON.parse(await fs.readFile(path, 'utf8'))
        }
      } catch { /* no cache yet */ }
    }
    if (!raw) {
      const res = await fetch('https://models.dev/api.json', {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      })
      if (!res.ok) throw new Error(`models.dev ${res.status}`)
      raw = await res.json()
      if (dir) {
        try {
          const fs = await import('node:fs/promises')
          await fs.mkdir(dir, { recursive: true })
          await fs.writeFile(`${dir}/prices.json`, JSON.stringify(raw))
        } catch { /* cache is a bonus, not a requirement */ }
      }
    }
    state.book = index(raw)
    state.at = Date.now()
    state.failed = false
  }

  /** Kick off a load if the book is stale. Never throws, never blocks. */
  function ensure() {
    if (!cfg.prices || state.inflight) return
    if (state.book && Date.now() - state.at < cfg.priceTtlMs) return
    if (!state.book && state.failed && Date.now() - state.at < 60_000) return
    state.inflight = load()
      .catch(error => {
        state.failed = true
        state.at = Date.now()
        logger.debug?.(`dsh-session-matrix: price book unavailable: ${error?.message ?? error}`)
      })
      .finally(() => { state.inflight = null })
  }

  /**
   * @param provider - session provider id.
   * @param model - session model id.
   * @returns `{input, output, cacheRead, cacheWrite}` per 1M tokens, or null.
   */
  function lookup(provider, model) {
    const book = state.book
    if (!book || !model) return null
    const prov = normalizeProvider(provider)
    const direct = book.byProvider.get(prov)?.get(model)
    if (direct) return direct
    for (const [pid, table] of book.byProvider) {
      if (!(pid.includes(prov) || prov.includes(pid))) continue
      const hit = table.get(model)
      if (hit) return hit
    }
    const list = book.byModel.get(model)
    return list && list.length === 1 ? list[0].price : null
  }

  function info() {
    return {
      ready: Boolean(state.book),
      enabled: Boolean(cfg.prices),
      failed: state.failed,
      source: state.source,
      providers: state.book?.byProvider.size ?? 0,
      fetchedAt: state.at || null,
      /** Official statutory-holiday calendar years backing peak/off-peak pricing. */
      holidayCalendar: {
        years: COVERAGE.years,
        firstYear: COVERAGE.firstYear,
        lastYear: COVERAGE.lastYear,
        label: coverageLabel(),
      },
    }
  }

  return { ensure, lookup, info }
}

/**
 * Estimate what the usage would cost at list price.
 * @param usage - `{uncached, cacheRead, cacheWrite, output}`.
 * @param price - per-million-token prices.
 * @returns USD amount, or null.
 */
function costOf(usage, price) {
  if (!usage || !price) return null
  return (usage.uncached * price.input
    + usage.cacheRead * price.cacheRead
    + usage.cacheWrite * price.cacheWrite
    + usage.output * price.output) / 1_000_000
}

/**
 * Cost from the timeline's peak / off-peak buckets.
 *
 * `contextTimeline.cost` keeps usage split by provider, model and billing
 * window. DeepSeek bills its peak windows (Beijing time, Mon–Fri 09:00–12:00
 * and 14:00–18:00) at twice the listed rate — models.dev publishes the off-peak
 * rate — so the two buckets cannot be priced identically.
 *
 * The result is also converted to CNY with the same `1 CNY = 0.15 USD` the
 * dsh-context plugin uses, so both panels show the same number for the same
 * session instead of disagreeing by a rounding convention.
 * @param timeline - `contextTimeline` wire value.
 * @param lookup - `(provider, model) => price | null`.
 * @returns `{ usd, cny, buckets, peakBuckets }` or null when nothing is priced.
 */
export function costOfBuckets(timeline, lookup, cnyLookup = () => null) {
  const cost = timeline?.cost
  if (!cost || typeof cost !== 'object') return null
  let cny = 0
  let buckets = 0
  let peakBuckets = 0
  let official = 0
  for (const [provider, models] of Object.entries(cost)) {
    for (const [model, byKind] of Object.entries(models ?? {})) {
      // DeepSeek's own price list is quoted in CNY and is authoritative for its
      // models; models.dev only covers third-party routes, and converting it at
      // a fixed rate is off by ~2% on v4-pro. Prefer the official table.
      const local = cnyLookup(provider, model)
      const remote = local ? null : lookup(provider, model)
      if (!local && !remote) continue
      if (local) official += 1
      // dsh-context 把「非 DeepSeek 提供方」的桶也标成 peak（它用
      // `isDeepSeek(provider) && !peakNow` 决定 off）。×2 只对 DeepSeek 的
      // 官方峰时价成立，第三方模型一律按 1× 计，否则路由模型会被翻倍。
      // provider 可能为空（request 头没写 config.provider），此时按 DeepSeek
      // 处理：本插件的计费主场景就是 DeepSeek，空串不该让峰时漏乘 2。
      const prov = String(provider ?? '').trim().toLowerCase()
      const deepseek = prov === '' || prov.includes('deepseek')
      for (const [kind, usedRaw] of Object.entries(byKind ?? {})) {
        // A malformed bucket (host projection glitch) must degrade to zero,
        // never NaN — one NaN here poisons the aggregate cost for the whole
        // subtree. The host has never emitted cacheWriteTokens (grepped the
        // full asar): DeepSeek bills a cache write as uncached input, which
        // the uncached bucket already carries.
        if (!usedRaw || typeof usedRaw !== 'object') continue
        buckets += 1
        if (kind === 'peak') peakBuckets += 1
        const factor = kind === 'peak' && deepseek ? PEAK_FACTOR : 1
        const take = (v) => {
          const n = Number(v)
          return Number.isFinite(n) && n > 0 ? n : 0
        }
        const used = {
          uncached: take(usedRaw.uncached),
          cacheRead: take(usedRaw.cacheRead),
          cacheWrite: take(usedRaw.cacheWrite),
          output: take(usedRaw.output),
        }
        if (local) {
          // DeepSeek bills a cache write as uncached input — the official table
          // has no separate write row, and the host has never emitted the field.
          // Price it at miss if a future host starts reporting it.
          cny += factor * (used.uncached * local.miss
            + used.cacheRead * local.hit
            + used.cacheWrite * local.miss
            + used.output * local.out) / 1_000_000
        } else {
          cny += factor * costOf(used, remote) * CNY_PER_USD
        }
      }
    }
  }
  if (!buckets) return null
  return { cny, usd: cny / CNY_PER_USD, buckets, peakBuckets, officialModels: official }
}

/**
 * Build the plugin.
 * @param ctx - Cordis context.
 * @param config - row config (all fields optional).
 */
export function apply(ctx, config = {}) {
  const cfg = { ...DEFAULTS, ...config }
  const logger = ctx.logger ?? console
  /** List prices for the cost estimate; optional and never blocking. */
  const priceBook = createPriceBook(ctx, cfg, logger)

  /** id → { at, dto } */
  const cache = new Map()

  // sessionPersistence is optional: get() throws for a service that is not in
  // the inject list, and an older host may not mount it at all. Reads prefer it
  // and fall back to the file scanner.
  let persistence = null
  try {
    persistence = ctx.get?.('sessionPersistence') ?? ctx.sessionPersistence ?? null
  } catch {
    persistence = null
  }

  /** `${id}|${revision}` → in-flight read, so two collects never open two handles. */
  const inflightSplits = new Map()

  /** Sessions skipped because their log exceeds `logMaxFileBytes`. */
  const oversize = new Set()
  const maxFileBytes = Math.max(1, cfg.logMaxFileBytes ?? 32 * 1024 * 1024)

  /** Session-log index and its timestamp; see indexSessionLogs(). */
  let logIndex = null
  let logIndexAt = 0

  let inflight = null
  let lastCollectedAt = 0
  let dirty = true

  /**
   * Background log-stat job state.
   *
   * `logVersion` is bumped every time a job finishes; a collect that built its
   * rows *before* that bump marks itself dirty so the next poll carries the
   * numbers instead of serving a stale snapshot until the 45 s TTL expires.
   */
  let logJob = null
  let logVersion = 0
  /** Files deferred by the per-round budget in the last job. */
  let logBacklog = 0

  const projections = () => ctx.get?.('sessionProjections') ?? ctx.sessionProjections
  const registry = () => ctx.get?.('workspaceRegistry') ?? ctx.workspaceRegistry
  const titles = () => ctx.get?.('sessionTitle') ?? ctx.sessionTitle

  /**
   * Read the authoritative title for a session that is currently live.
   *
   * The `title` projection value is a **plain string** (`string | null`), not
   * an object — reading `.title` off it silently yields `undefined` and used to
   * turn every row into the "Untitled session" fallback. The `sessionTitle`
   * service is the same fold, exposed without the projection envelope, so it is
   * preferred for live sessions and costs one in-memory lookup.
   * @param rec - session record.
   * @returns title text, or undefined when the session is cold / untitled.
   */
  function liveTitle(rec) {
    if (rec.live !== true) return undefined
    const id = rec.header?.id
    const sessions = ctx.get?.('sessions') ?? ctx.sessions
    if (!id || typeof sessions?.get !== 'function') return undefined
    try {
      const session = sessions.get(id)
      if (!session) return undefined
      const text = titles()?.get?.(session)?.title
      return typeof text === 'string' && text.trim() ? text.trim() : undefined
    } catch {
      return undefined
    }
  }

  /**
   * Read one session's projection values.
   *
   * 0.3.0 宿主把投影的运行时状态拆进了 SessionData（SessionData 承载状态，
   * 注册表只负责驱动与客户端视图），读取面随之变化：
   * - `sessionQuery.inspectSession` 已移除，统一入口是 `observeSession(id)`，
   *   返回的 lease 自带 `projections`（注册表挂载时对全量客户端键的一致切面）；
   * - `sessionProjections.snapshot` 弃用，新读面是 `getProjections(session | data, keys)`；
   * - `sessionProjectionCache.cachedSnapshot` 已移除（缓存改为给 SessionData
   *   播种的检查点行，不再对外供值）。`observeSession` 自带按 revision 的
   *   prepared 缓存，冷读不再需要单独的缓存快路径。
   *
   * 兼容策略（同一份代码跑 0.2.2–0.3.x）：`observeSession` 自 0.2.2-rc.1 起
   * 就存在，且两个版本的 observation 都默认计算投影，所以它是最优先路径；
   * observation 没带投影时（注册表晚挂载等），用注册表读面按 keys 补读——
   * 0.3.0 走 `getProjections(obs.data, keys)`，cell 以只读数据视图为键，
   * 旧 `snapshot` 不接受数据视图、不做这步补读。更老的宿主才走
   * cachedSnapshot + inspectSession 兜底。
   * @param rec - session record.
   * @returns unwrapped projection values, or null.
   */
  function unwrapValues(values) {
    if (!values || typeof values !== 'object') return null
    const out = {}
    for (const [key, value] of Object.entries(values)) out[key] = unwrapCell(value)
    return out
  }

  async function readProjections(rec) {
    const id = rec?.header?.id
    if (!id) return null
    const sp = projections()
    const keys = [...BASE_KEYS, ...OPTIONAL_KEYS]
    const sq = ctx.sessionQuery

    // 统一观察面：活/冷会话同一入口。lease 必须释放，否则宿主的 prepared
    // 条目会被钉住不淘汰。
    if (sq && typeof sq.observeSession === 'function') {
      try {
        const obs = await sq.observeSession(id, { projectionMode: 'all' })
        try {
          let values = obs.projections?.values ?? null
          if ((!values || Object.keys(values).length === 0) && sp && obs.data
            && typeof sp.getProjections === 'function') {
            try {
              const snap = sp.getProjections(obs.data, keys)
              values = snap?.values ?? null
            } catch { /* obs.projections 已是可用结果 */ }
          }
          if (values) return unwrapValues(values)
        } finally {
          const fin = obs[Symbol.dispose]
          if (typeof fin === 'function') fin.call(obs)
        }
      } catch (error) {
        logger.debug?.(`dsh-session-matrix: observeSession failed for ${id}: ${error?.message ?? error}`)
        // 落到旧路径兜底。
      }
    }

    // 旧宿主（<0.2.2）兜底：cachedSnapshot 快路径 + inspectSession 读面。
    if (!sp || typeof sp.snapshot !== 'function') return null
    const cache = (() => { try { return ctx.get?.('sessionProjectionCache') ?? null } catch { return null } })()
    if (cache && typeof cache.cachedSnapshot === 'function') {
      try {
        const snap = cache.cachedSnapshot(rec.header, keys)
        let values = snap?.values ?? snap ?? null
        if (rec.live === true && values) {
          try {
            const live = await ctx.sessionQuery.inspectSession(id, session => sp.snapshot(session, keys))
            if (live?.values) values = { ...values, ...live.values }
          } catch { /* cached values are enough */ }
        }
        if (values) return unwrapValues(values)
      } catch { /* fall through to the inspect path */ }
    }
    const read = k => ctx.sessionQuery.inspectSession(id, session => sp.snapshot(session, k))
    try {
      const snap = await read(keys)
      return unwrapValues(snap?.values)
    } catch {
      for (const k of [[...BASE_KEYS, 'tokenUsage'], BASE_KEYS]) {
        try {
          const snap = await read(k)
          return unwrapValues(snap?.values)
        } catch { /* try the next, narrower key set */ }
      }
      logger.debug?.(`dsh-session-matrix: projection read failed for ${id}`)
      return null
    }
  }

  /**
   * The prompt size the panel speaks in.
   *
   * `contextTimeline` counts tokens by estimating every event, and that estimate
   * runs ~1.4× low on Chinese-heavy logs. The provider reports the real prompt
   * on every request, and `contextPressure` keeps it, so the same precedence
   * dsh-context uses applies here:
   *
   *   1. `projectedTokens` — what the *next* request would cost
   *   2. `pressureTokens`  — what the last request actually cost
   *   3. last request `prompt` + the heuristic delta since that sample
   *   4. the heuristic total (no provider sample yet)
   * @param timeline - `contextTimeline` wire value.
   * @param pressure - `contextPressure` wire value.
   * @returns `{ tokens, source }`; tokens is null when nothing is known.
   */
  function pressureOf(timeline, pressure) {
    const projected = positive(pressure?.projectedTokens)
    if (projected != null) return { tokens: projected, source: 'projected' }
    const sampled = positive(pressure?.pressureTokens)
    if (sampled != null) return { tokens: sampled, source: 'pressure' }
    const last = timeline?.last
    const total = num(timeline?.current?.total)
    if (last && num(last.prompt) != null && num(last.total) != null && total != null) {
      return { tokens: last.prompt + (total - last.total), source: 'prompt+delta' }
    }
    if (total != null) return { tokens: total, source: 'estimate' }
    return { tokens: null, source: null }
  }

  /**
   * Category breakdown, calibrated to the measured prompt size.
   *
   * The split between categories can only come from the event estimates, but the
   * *sum* must match the number shown everywhere else — otherwise the panel says
   * "4.8M used" while its own parts add up to 3.2M. So: build the estimate (using
   * `contextBreakdown` for the system / tools / message totals, which are more
   * accurate than the per-event sums), then scale the whole set onto `total`.
   * @param current - `contextTimeline.current`.
   * @param breakdown - `contextBreakdown` wire value.
   * @param total - measured prompt size.
   * @returns part → tokens, or null.
   */
  function partsOf(current, breakdown, total) {
    // 服务端有时只给 contextBreakdown（system / tools / message 总量），
    // 不给 contextTimeline.current。旧实现直接 return null，结果哪怕
    // systemTokens / toolsTokens 明明有值，七项构成也全变成 "—"。
    if (!current && !breakdown) return null
    const cur = current ?? {}
    const messageSum = MESSAGE_KEYS.reduce((n, k) => n + (num(cur[k]) ?? 0), 0)
    const messages = num(breakdown?.messageTokens) ?? messageSum
    const parts = {
      system: num(breakdown?.systemTokens) ?? (num(cur.system) ?? 0),
      tools: num(breakdown?.toolsTokens) ?? (num(cur.tools) ?? 0),
    }
    let assigned = 0
    for (const k of MESSAGE_KEYS) {
      const value = messageSum > 0 ? Math.round(messages * ((num(cur[k]) ?? 0) / messageSum)) : 0
      parts[k] = value
      assigned += value
    }
    // 没有逐类消息明细时，把 messageTokens 整块记在 user 上：
    // 总量是真的，细分不可得，比全空更接近事实。
    if (messageSum === 0 && messages > 0) parts.user = messages
    if (messageSum > 0 && assigned !== messages) {
      const biggest = MESSAGE_KEYS.reduce((a, b) => (parts[b] > parts[a] ? b : a), MESSAGE_KEYS[0])
      parts[biggest] = Math.max(0, parts[biggest] + (messages - assigned))
    }
    const sum = PART_KEYS.reduce((n, k) => n + (parts[k] ?? 0), 0)
    const measured = positive(total)
    if (measured != null && sum > 0 && measured !== sum) {
      const scale = measured / sum
      for (const k of PART_KEYS) parts[k] = Math.round((parts[k] ?? 0) * scale)
    }
    return parts
  }

  /**
   * Normalize one session record into the wire DTO.
   * @param rec - `SessionRecord` from `sessionQuery.listSessions()`.
   * @param values - projection values (may be null).
   * @param projectOf - resolver mapping a session id to its project title.
   * @returns normalized row.
   */
  function toDto(rec, values, projectOf, liveTitleText) {
    const header = rec.header ?? {}
    const id = header.id
    const logStats = LOG_SPLITS.get(id)
    const timeline = values?.contextTimeline ?? null
    const current = timeline?.current ?? null
    PROJ_CURRENT.set(id, current)
    const pressure = values?.contextPressure ?? null
    const breakdown = values?.contextBreakdown ?? null

    // Capacity comes from the newest recorded route; the pressure projection is
    // fresher than the timeline's copy when a model switch happened. Without
    // dsh-context the request events carry the window and the output
    // reservation, so the compaction point still exists.
    const capacity = positive(pressure?.contextWindow) ?? positive(timeline?.contextWindow)
      ?? positive(logStats?.contextWindow) ?? null
    const maxOutputTokens = timeline?.maxOutputTokens ?? logStats?.maxOutputTokens ?? null
    const pressureTokens = pressureOf(timeline, pressure)
    // `total` is the number the panel, the threshold and the tooltip all speak
    // in: the provider-reported prompt size (or the documented fallback chain).
    // Without dsh-context the composed estimate IS the prompt size the panel
    // can speak in — the projections' totals do not exist on that machine.
    // A zero-total fold means "no billable context", not a measurable size.
    const compTotal = positive(logStats?.total)
    const total = pressureTokens.tokens ?? current?.total ?? compTotal ?? null
    const estimatedTotal = current?.total ?? compTotal ?? null
    const ratio = capacity && total != null ? total / capacity : null
    const point = compactPointOf(capacity, maxOutputTokens)

    const usage = usageOf(values)
    // 构成优先级：当前窗口的逐类明细（contextTimeline.current）→ 日志折叠的
    // 七项比例（message 总量用 breakdown 校准）→ 只有 breakdown 三总量时的
    // 最后兜底。旧顺序把「只有 breakdown」排在日志前面，会把 messageTokens
    // 整块记到 user，面板显示成「用户输入 94.8% / 助手回复 0.0%」，看起来
    // 像真实细分。
    let parts = null
    let partsSource = null
    if (current) {
      parts = partsOf(current, breakdown, total)
      partsSource = parts == null ? null : 'projection'
    } else if (logStats?.parts && MESSAGE_KEYS.some(k => (logStats.parts[k] ?? 0) > 0)) {
      parts = partsOf(logStats.parts, breakdown, total)
      partsSource = parts == null ? null : 'composed'
    } else if (breakdown) {
      parts = partsOf(null, breakdown, total)
      partsSource = parts == null ? null : 'breakdown'
    }
    COMP_PARTS.set(id, logStats?.parts ?? null)

    // The model picker is a core projection; `contextTimeline` is not (it comes
    // from dsh-context). Resolve once and use it for both the label and pricing,
    // so a host without that plugin still prices what it can.
    const modelName = timeline?.model ?? values?.modelSelection?.lastUsed?.model ?? null
    const providerName = timeline?.provider ?? values?.modelSelection?.lastUsed?.provider ?? null

    // Prefer the projection's own peak/off buckets. When the host has none (no
    // dsh-context), use the split reconstructed from the session log; the
    // lifetime totals times `peakFactor` is the last resort.
    const projectionBuckets = costOfBuckets(timeline, priceBook.lookup, deepseekCny)
    // Compaction counts come from the log pipeline regardless of where the
    // usage buckets came from — a projection-priced session still has a log.
    const split = projectionBuckets ? null : logStats
    const logBuckets = !projectionBuckets && split && (split.peak || split.off)
      ? costOfBuckets(
        { cost: { [providerName ?? 'deepseek']: { [modelName ?? 'unknown']: { peak: split.peak, off: split.off } } } },
        priceBook.lookup,
        deepseekCny,
      )
      : null
    const buckets = projectionBuckets ?? logBuckets
    const fallbackUsd = costOf(usage, priceBook.lookup(providerName, modelName))
    // No time buckets in core projections: the caller decides how much of the
    // usage to treat as peak rather than guessing here.
    const peakFactor = Number.isFinite(cfg.peakFactor) ? Math.min(2, Math.max(1, cfg.peakFactor)) : 1
    const costCny = buckets ? buckets.cny : (fallbackUsd == null ? null : fallbackUsd * CNY_PER_USD * peakFactor)
    // Which path priced this session: the projection's own buckets, the split
    // rebuilt from the log, or lifetime totals × peakFactor.
    const costSource = projectionBuckets ? 'projection' : logBuckets ? 'log' : (fallbackUsd == null ? null : 'totals')
    const costUsd = costCny == null ? null : costCny / CNY_PER_USD

    // Turns and steps are NOT on the timeline's wire view: `sessionStats` is
    // where the Host keeps them (it is the same fold the conversation footer
    // renders "55 轮 406 步" from). Reading `timeline.turns` produced a wall of
    // "— / —" for every session.
    const stats = values?.sessionStats ?? null
    const turns = num(stats?.turns) ?? num(timeline?.last?.turn) ?? null
    const steps = num(stats?.steps) ?? null

    const activity = values?.contextActivity?.days ?? null
    const activityDays = {}
    if (activity) {
      for (const [day, v] of Object.entries(activity)) {
        activityDays[day] = { tokens: v?.tokens ?? 0, requests: v?.requests ?? 0 }
      }
    }

    // The `title` projection folds to `string | null`; older snapshots and
    // `sessionListMetadata` may still carry an object, so accept both shapes.
    const projected = unwrapCell(values?.title)
    const listMeta = unwrapCell(values?.sessionListMetadata) ?? null
    const fromProjection = typeof projected === 'string'
      ? projected
      : (projected?.title ?? listMeta?.title ?? null)
    const fromPrompt = listMeta?.lastPrompt
      ? String(listMeta.lastPrompt).slice(0, 64)
      : null
    const blank = listMeta?.blank === true
    const created = header.createdAt ? new Date(header.createdAt) : null
    const stamp = created && !Number.isNaN(created.getTime())
      ? `${String(created.getMonth() + 1).padStart(2, '0')}-${String(created.getDate()).padStart(2, '0')}`
      : null
    const title =
      (typeof liveTitleText === 'string' && liveTitleText.trim()) ? liveTitleText.trim()
        : (typeof fromProjection === 'string' && fromProjection.trim()) ? fromProjection.trim()
          : (fromPrompt && fromPrompt.trim()) ? fromPrompt.trim()
            : blank ? '新会话'
              : header.origin === 'subagent'
                ? `子代理${stamp ? ' · ' + stamp : ''}`
                : `未命名会话${stamp ? ' · ' + stamp : ''}`

    const rowRisk = riskLevel(ratio, point, cfg, logStats)
    // ── KV 缓存「可能已过期」提示 ──────────────────────────────────
    // lastPromptAt 只由真人 user/message 推进（checkpoint 不算），正是「上一次
    // 真正向模型发起请求」的时间；间隔超过保留窗口时，续聊的上下文大概率按
    // 缓存未命中重新计费、首字也更慢。压缩会改写前缀，命中率本来也会重置。
    const preset = values?.agentPreset ?? null
    const lastPromptAt = values?.sessionListMetadata?.lastPromptAt ?? null
    const cacheKind = preset === 'chat' ? 'chat' : 'agent'
    const cacheGapDays = lastPromptAt == null ? null : (Date.now() - lastPromptAt) / 86400000
    const cacheCold = cacheGapDays != null && cacheGapDays >= CACHE_RETENTION_DAYS[cacheKind]
    return {
      id,
      preset,
      presetKind: cacheKind,
      lastPromptAt,
      cacheGapDays,
      cacheRetentionDays: CACHE_RETENTION_DAYS[cacheKind],
      cacheCold,
      title,
      project: projectOf(id, header),
      origin: header.origin === 'subagent' ? 'subagent' : 'user',
      parentId: header.parentSession ?? null,
      cwd: header.cwd ?? null,
      createdAt: header.createdAt ?? null,
      live: rec.live === true,
      persisted: rec.persisted === true,
      blank: values?.sessionListMetadata?.blank === true,
      model: modelName,
      provider: providerName,
      contextWindow: capacity,
      maxOutputTokens: timeline?.maxOutputTokens ?? null,
      total,
      ratio,
      /** Where `total` came from: projected | pressure | prompt+delta | estimate. */
      contextSource: pressureTokens.source
        ?? (compTotal != null && total === compTotal ? 'composed' : null),
      /** The event-estimate total, kept only to explain the gap in a tooltip. */
      estimatedTotal,
      /** Where this session compacts; the panel colours against this, not 100%. */
      compactRatio: point?.ratio ?? null,
      compactTokens: point?.tokens ?? null,
      compactRetain: point?.retain ?? null,
      parts,
      partsSource,
      turns,
      steps,
      usage,
      costUsd,
      costCny,
      costSource,
      /** Calendar years in this session's log that have no official holiday notice. */
      costUncoveredYears: logStats?.uncoveredYears ?? [],
      costCalendarIncomplete: Boolean(logStats?.uncoveredYears?.length),
      costBuckets: buckets ? buckets.buckets : 0,
      costPeakBuckets: buckets ? buckets.peakBuckets : 0,
      updatedAt: values?.sessionListMetadata?.lastPromptAt ?? header.createdAt ?? null,
      activityDays,
      compactions: logStats?.compactions ?? null,
      prunes: logStats?.pruneCompactions ?? null,
      lastCompactionAt: logStats?.lastCompactionAt ?? null,
      firstApproach: rowRisk === 'warn' && logStats?.compactions === 0 && ratio >= (point?.ratio ?? Infinity) * cfg.criticalFactor,
      risk: rowRisk,
      contextAvailable: total != null,
    }
  }

  /**
   * Resolve project membership for every session: direct workspace membership
   * first, then the parent chain, then a cwd tail, then "Ungrouped".
   * @param records - session records.
   * @returns resolver + project rows.
   */
  function buildProjects(records) {
    const reg = registry()
    const workspaces = typeof reg?.list === 'function' ? (reg.list() ?? []) : []

    const direct = new Map()
    const projects = []
    for (const w of workspaces) {
      const title = w.title ?? w.path ?? w.id
      projects.push({ id: w.id, title, path: w.path ?? null, count: w.sessionIds?.length ?? 0 })
      for (const sid of w.sessionIds ?? []) direct.set(sid, title)
    }

    const headerById = new Map()
    for (const rec of records) {
      const h = rec.header ?? {}
      if (h.id) headerById.set(h.id, h)
    }

    /**
     * @param id - session id.
     * @param header - its header.
     * @returns project title.
     */
    /** Workspaces with a usable path, for cwd-based attribution. */
    const byPath = projects
      .map(w => ({ title: w.title, path: normPath(w.path) }))
      .filter(w => w.path)

    /**
     * Attribute a cwd to a workspace: contained path first, then a near-name
     * match (a typo'd folder such as `D:////AIVdeio` next to `D:////AIVideo`).
     * Without this, every stray directory invented its own "project" and the
     * chip row no longer matched the workspaces the user actually has.
     * @param cwd - the session's working directory.
     * @returns workspace title, or '' when it belongs to no workspace.
     */
    function projectFromCwd(cwd) {
      const value = normPath(cwd)
      if (!value) return ''
      for (const w of byPath) {
        if (value === w.path || value.startsWith(`${w.path}/`)) return w.title
      }
      const base = value.split('/').pop() ?? ''
      let best = null
      for (const w of byPath) {
        const other = w.path.split('/').pop() ?? ''
        if (!other || Math.abs(other.length - base.length) > 2) continue
        const distance = editDistance(base, other)
        if (distance <= 2 && (best === null || distance < best.distance)) {
          best = { distance, title: w.title }
        }
      }
      return best ? best.title : ''
    }

    function projectOf(id, header) {
      let cursor = id
      for (let depth = 0; depth < 12 && cursor; depth += 1) {
        if (direct.has(cursor)) return direct.get(cursor)
        const h = headerById.get(cursor)
        cursor = h?.parentSession ?? (cursor === id ? header?.parentSession : undefined)
      }
      return projectFromCwd(header?.cwd)
    }

    return { projectOf, projects }
  }

  /**
   * Run `worker` over `items` with a concurrency cap and a wall-clock budget.
   * Items not reached within the budget keep their previous cache entry.
   * @param items - work items.
   * @param worker - async perform.
   * @param limit - max in flight.
   * @param budgetMs - soft deadline.
   */
  async function mapLimited(items, worker, limit, budgetMs) {
    const started = Date.now()
    let index = 0
    const runners = Array.from({ length: Math.min(limit, items.length || 1) }, async () => {
      while (index < items.length) {
        if (Date.now() - started > budgetMs) return
        const current = index
        index += 1
        try {
          await worker(items[current], current)
        } catch (error) {
          // One malformed session must not cost every other session its row:
          // collect() would otherwise serve the last good payload forever.
          logger.debug?.(`dsh-session-matrix: session collect failed: ${error?.message ?? error}`)
        }
      }
    })
    await Promise.all(runners)
  }

/**
 * Archived sessions, as the native sidebar sees them.
 *
 * DSH keeps this out of the session records: it lives in the workspace storage
 * table (`storages/workspace.json`) as `archivedSessionIds`. The native list
 * hides those sessions, so this panel must hide them too — otherwise the two
 * lists disagree about what exists.
 *
 * Read defensively: an older or newer host may move the table, so the walk looks
 * for the key at any depth, and a missing file simply means "nothing archived".
 * @returns set of archived session ids.
 */
  async function archivedSessionIds() {
    const home = ctx.get?.('dshHomePath') ?? ctx.dshHomePath
    if (typeof home !== 'function') return new Set()
    try {
      const fs = await import('node:fs/promises')
      const file = home('storages', 'workspace.json')
      const raw = JSON.parse(await fs.readFile(file, 'utf8'))
      const ids = new Set()
      const walk = (node, depth) => {
        if (!node || typeof node !== 'object' || depth > 6) return
        for (const [key, value] of Object.entries(node)) {
          if (key === 'archivedSessionIds' && Array.isArray(value)) {
            for (const id of value) if (typeof id === 'string') ids.add(id)
            continue
          }
          walk(value, depth + 1)
        }
      }
      walk(raw, 0)
      return ids
    } catch {
      return new Set()
    }
  }

  /**
   * Map every session id to its log file. Rebuilt at most once a minute: the
   * directory layout is `sessions/<workspace>/<sessionId>/session.vN.jsonl[.zstd]`
   * and the highest generation wins (0.3.0 keeps writing v4, but the reader
   * must not silently break on a future bump).
   * @returns Map id → absolute path.
   */
  async function indexSessionLogs() {
    if (logIndex && Date.now() - logIndexAt < 60_000) return logIndex
    const fs = await import('node:fs/promises')
    const path = await import('node:path')
    const map = new Map()
    const home = ctx.get?.('dshHomePath') ?? ctx.dshHomePath
    if (typeof home !== 'function') return map
    try {
      const root = home('sessions')
      for (const ws of await fs.readdir(root, { withFileTypes: true })) {
        if (!ws.isDirectory()) continue
        const wsPath = path.join(root, ws.name)
        for (const entry of await fs.readdir(wsPath, { withFileTypes: true })) {
          if (!entry.isDirectory()) continue
          // The directory is the bare uuid; session ids carry a `session-` prefix.
          // 代号无关：当前写入代是 session.v4.jsonl.zstd，但目录里可能同时留着
          // 旧代（session.jsonl / session.v3…）。挑版本号最高的那一代读，避免
          // 宿主将来 bump 到 v5 时冷日志统计静默失明。
          const dir = path.join(wsPath, entry.name)
          let best = null
          for (const f of await fs.readdir(dir)) {
            const m = /^session(?:\.v(\d+))?\.jsonl(\.zstd)?$/.exec(f)
            if (!m) continue
            const gen = Number(m[1] ?? 0)
            if (best === null || gen > best.gen) best = { gen, name: f }
          }
          if (!best) continue
          const file = path.join(dir, best.name)
          map.set(entry.name, file)
          map.set(entry.name.startsWith('session-') ? entry.name : `session-${entry.name}`, file)
        }
      }
    } catch {
      // No sessions directory (fresh install) is not an error.
    }
    logIndex = map
    logIndexAt = Date.now()
    return map
  }

  /**
   * Rebuild the peak/off split for sessions whose log changed.
   *
   * Budgeted on purpose: each file costs a few dozen milliseconds, and a cold
   * start must not block the first paint for seconds. Smallest files go first
   * so the common case warms up within one or two polls.
   * @param records - session records about to be collected.
   */
  /**
   * Read one session's split through the official persistence service.
   *
   * `open(id,'read')` returns events that are already parsed, so this path skips
   * zstd entirely, and `stat().revision` is the change token DSH documents for
   * caching (equal revisions may be treated as unchanged). Returns null when the
   * service is absent, the session is not materialized, or the read fails — the
   * caller then falls back to the file scanner.
   * @param id - session id.
   * @returns cached or freshly computed entry, or null.
   */
  /**
   * Read one session's split through the official persistence service.
   *
   * `open(id,'read')` returns events that are already parsed, so this path needs
   * neither zstd nor the log-file index. `stat().revision` is the documented
   * change token: an equal revision is a cache hit, a different revision is a
   * real change and must be re-read — the 256 KB / 60 s throttle that used to
   * sit here belonged to the file path and contradicted the token's meaning.
   * Cost control lives in the caller (per-collect budget) and in `inflight`,
   * which collapses concurrent reads of the same revision into one handle.
   * @param id - session id.
   * @returns `{ entry, read }`, or null when persistence cannot answer.
   */
  async function splitFromPersistence(id) {
    if (!persistence?.stat || !persistence?.open) return null
    const at = Date.now()
    let snapshot
    try {
      snapshot = await persistence.stat(id)
    } catch {
      return null
    }
    if (!snapshot) return null
    const revision = String(snapshot.revision ?? '')
    const size = Number(snapshot.sizeBytes) || 0
    if (size > maxFileBytes) {
      // Over the ceiling: leave the previous split in place and record that this
      // session is not covered, rather than reading it whole.
      oversize.add(id)
      return { skipped: true, size }
    }
    oversize.delete(id)
    const hit = LOG_SPLITS.get(id)
    if (revision && hit?.revision === revision) return { entry: hit, read: false, size }

    const key = `${id}|${revision}`
    const running = inflightSplits.get(key)
    if (running) {
      const entry = await raceTimeout(running, cfg.logReadTimeoutMs)
      if (entry === TIMED_OUT) return { skipped: true, size }
      return entry ? { entry, read: false, size } : null
    }

    const job = (async () => {
      const handle = await persistence.open(id, 'read')
      try {
        const result = await handle.read()
        const events = result?.events ?? []
        const split = splitUsageEvents(events)
        const entry = {
          revision,
          size,
          at: Date.now(),
          peak: split?.peak ?? null,
          off: split?.off ?? null,
          uncoveredYears: split?.uncoveredYears ?? [],
          ...countCheckpoints(events),
          ...composeFromEvents(events),
        }
        LOG_SPLITS.set(id, entry)
        cache.delete(id)
        return entry
      } finally {
        try { await handle.close?.() } catch { /* already closed */ }
      }
    })()

    inflightSplits.set(key, job)
    try {
      const entry = await raceTimeout(job, cfg.logReadTimeoutMs)
      if (entry === TIMED_OUT) {
        // 宿主这次读取超时（句柄等待、坏日志）：撤掉占位，下一轮重新尝试，
        // 否则后来每一轮都会 await 这个可能永远不完成的 promise。
        if (inflightSplits.get(key) === job) inflightSplits.delete(key)
        logger.warn?.(`dsh-session-matrix: read timed out for ${id} after ${Date.now() - at}ms`)
        return { skipped: true, size }
      }
      return { entry, read: true, size }
    } catch {
      return null
    } finally {
      if (inflightSplits.get(key) === job) inflightSplits.delete(key)
    }
  }

  async function refreshLogSplits(records, focusId = null) {
    if (!cfg.peakFromLogs) return { read: 0, deferred: 0 }
    const maxFiles = Math.max(1, cfg.logBudget)
    const maxBytes = Math.max(1, cfg.logBudgetBytes)
    // 墙钟预算：字节数不是代价的代理——同样 20MB，一个日志可能 200ms、另一个
    // 因为事件多要 1.5s。超过这一轮的时间预算就停下，剩下的留给下一轮（会话
    // 修订号没变的不重复解析）。它保证后台统计不会把主线程占满。
    const startedAt = Date.now()
    const maxMs = Math.max(100, cfg.logBudgetMs)
    let parsed = 0
    let bytes = 0
    let skipped = 0

    // 预算必须花在用户正在看的会话上：冷启动时 LOG_SPLITS 为空，而每轮最多读
    // 6 个文件 / 8MB——大日志（13MB、20MB 实测）一轮就能吃满预算。排序键：
    //   ① 宿主当前打开（live）的会话最先——用户正盯着它，数字必须马上出现；
    //   ② 其次按最近一次真人请求倒序——刚聊过的会话优先于陈年会话。
    // 没有这条，谁先有数字就取决于会话列表顺序，面板打开初期大半行是空的。
    const recency = rec => {
      const at = Number(rec?.values?.sessionListMetadata?.lastPromptAt ?? rec?.header?.createdAt ?? 0)
      return (rec?.live === true ? 2e15 : 0) + (rec?.header?.id === focusId ? 1e15 : 0) + at
    }
    const ordered = records.length > 1 ? [...records].sort((a, b) => recency(b) - recency(a)) : records

    // Phase 1 — official persistence. This must not require zstd, and it must
    // not require the log-file index: an installed host can answer entirely
    // from parsed events. Only a changed revision costs a read.
    const remaining = []
    for (const rec of ordered) {
      const id = rec.header?.id
      if (!id) continue
      if (parsed >= maxFiles) { remaining.push(rec); continue }
      // 已载入（宿主正打开）或用户正在看（focus）的会话不受字节预算限制：
      // 用户此刻就在看它，数字必须马上出现。大日志（13–20MB）一轮就能把预算
      // 吃满，这些会话若也排队，「已压缩 9 次」会长时间缺位（真机反馈）。
      const live = rec.live === true || id === focusId
      // The soft budget is checked before the read, not after: adding a file and
      // then discovering it blew the budget is how one 50 MB log used to stall a
      // whole poll.
      if (!live && bytes > 0 && bytes >= maxBytes) { remaining.push(rec); continue }
      // 时间预算（非 live 才受限）：后台任务也不能一轮占满主线程。
      if (!live && bytes > 0 && Date.now() - startedAt > maxMs) { remaining.push(rec); continue }
      const readAt = Date.now()
      const official = await splitFromPersistence(id)
      if (Date.now() - readAt > 800) {
        logger.debug?.(`dsh-session-matrix: slow split ${id} (${Date.now() - readAt}ms)`)
      }
      if (!official) { remaining.push(rec); continue }
      if (official.skipped) { parsed += 0; continue }
      if (official.read) {
        parsed += 1
        bytes += official.size ?? 0
      }
    }
    if (!remaining.length) return { read: parsed, deferred: 0 }

    // Phase 2 — file fallback. Only now do zstd and the directory index matter.
    const zlib = await import('node:zlib')
    const zstd = zlib.zstdDecompressSync
    if (typeof zstd !== 'function') return
    const fs = await import('node:fs/promises')
    const index = await indexSessionLogs()
    const todo = []
    for (const rec of remaining) {
      const id = rec.header?.id
      const file = id ? index.get(id) : null
      if (!file) continue
      try {
        const stat = await fs.stat(file)
        if (stat.size > maxFileBytes) {
          oversize.add(id)
          continue
        }
        const hit = LOG_SPLITS.get(id)
        if (hit && hit.mtime === stat.mtimeMs && hit.size === stat.size) continue
        // The fallback has no revision token, so it keeps the growth throttle:
        // an active session appends constantly and a 20 MB decompress per poll
        // would cost a second. The persistence path above does not need this.
        if (hit && stat.size - hit.size < 256 * 1024 && Date.now() - (hit.at ?? 0) < 60_000) continue
        todo.push({ id, file, stat, live: rec.live === true })
      } catch {
        // A session without a log file simply has no usage to split.
      }
    }
    // 不再按体积升序：那会把体积小的会话优先塞进预算，而用户最常看的恰恰是
    // 已经灌满上下文的大会话（它们的压缩/缓存统计最要紧）。todo 已按最近请求
    // 排序继承下来；装不进剩余预算的大文件会被跳过，后面的小文件仍能读。
    for (const item of todo) {
      if (parsed >= maxFiles) break
      // Do not start a file that cannot fit in what is left of the budget; a
      // smaller one later in the queue can still be read this round.
      // 例外：宿主动态打开的会话（live）不受字节预算限制，见 Phase 1 同款注释。
      if (!item.live && bytes > 0 && bytes + item.stat.size > maxBytes) { skipped += 1; continue }
      if (!item.live && bytes > 0 && Date.now() - startedAt > maxMs) { skipped += 1; continue }
      parsed += 1
      bytes += item.stat.size
      const stamp = { mtime: item.stat.mtimeMs, size: item.stat.size }
      try {
        const buf = await fs.readFile(item.file)
        const text = decompressFrames(buf, zstd)
        // 名字不能叫 parsed：外层那个是「本轮读了多少文件」的计数器。
        const events = text.split('\n').map((line) => {
          try { return JSON.parse(line) } catch { return null }
        })
        const split = splitUsageText(text)
        LOG_SPLITS.set(item.id, {
          ...stamp,
          at: Date.now(),
          peak: split?.peak ?? null,
          off: split?.off ?? null,
          uncoveredYears: split?.uncoveredYears ?? [],
          ...countCheckpoints(events),
          ...composeFromEvents(events),
        })
        // The DTO cache may hold a totals-priced copy: drop it so the next
        // collect re-prices with the buckets we just found.
        cache.delete(item.id)
      } catch {
        LOG_SPLITS.set(item.id, { ...stamp, at: Date.now(), peak: null, off: null, uncoveredYears: [] })
        cache.delete(item.id)
      }
    }
    return { read: parsed, deferred: skipped }
  }

  /**
   * Kick the log-stat refresh as a single background job.
   *
   * The first overview must not wait for it: parsing a dozen logs (13–20 MB in
   * real homes) costs hundreds of milliseconds to seconds, and it only enriches
   * rows with compaction counts / peak-hour buckets. The panel gets its rows
   * immediately and the numbers land one poll later.
   * @param records - session records to cover.
   * @param focusId - session the user is looking at (read without budget).
   * @returns the running job (the existing one when a round is already in flight).
   */
  function scheduleLogStats(records, focusId) {
    if (logJob) return logJob
    // 关键：让本次响应先发出去，再开始解析。日志解析是同步重活（20MB 的
    // zstd 解压 + 数千行 JSON.parse），立刻开跑会把事件循环占住，overview
    // 的序列化/写回就被排在它后面——首屏反而更慢（实测 604ms vs 预期 ~150）。
    logJob = (async () => {
      await new Promise(resolve => setTimeout(resolve, 0))
      let fresh = 0
      try {
        // 宿主侧某次读取挂起（句柄清理异常、坏日志）时不能让这个任务永久占位：
        // 超时即放弃本轮，下一轮重来。没有这道闸，「后台补齐」会变成永不补齐。
        const result = await Promise.race([
          refreshLogSplits(records, focusId),
          new Promise((_, reject) => setTimeout(
            () => reject(new Error(`log stats timed out after ${cfg.logBudgetMs * 8}ms`)),
            Math.max(4000, cfg.logBudgetMs * 8),
          )),
        ])
        fresh = result.read
        logBacklog = result.deferred
      } catch (error) {
        logBacklog = 0
        logger.warn?.(`dsh-session-matrix: log stats failed: ${error?.stack ?? error}`)
      } finally {
        logJob = null
        // 只有真读到新内容才标脏。会话没变时（修订号相同）本轮是纯 stat，
        // 不能标脏——否则每 15 秒的轮询都会产出新 generatedAt，客户端会把
        // 所有嵌入分栏重挂一遍，等于自己制造卡顿。
        if (fresh > 0) {
          logVersion += 1
          dirty = true
        }
      }
    })()
    return logJob
  }

  /**
   * Collect the full overview. Live sessions read first; cold sessions fill in
   * under the concurrency/budget caps and reuse the projection cache.
   * @returns overview payload.
   */
  async function collect(focusId = null) {
    // 分阶段耗时：面板首屏到底花在哪一段（列表 / 投影 / 组行），用户报
    // 「打开很慢」时不用再猜。数值随 payload 下发，任何一份诊断快照都带。
    const tStart = Date.now()
    // Fire-and-forget: the price book may need the network, and an overview
    // must never wait on it. First call reports `costUsd: null`, the next one
    // (15s later, from the panel's own poll) has the numbers.
    priceBook.ensure()
    let records = (await ctx.sessionQuery.listSessions()) ?? []
    const tListed = Date.now()
    const { projectOf, projects } = buildProjects(records)
    // Hide what the native sidebar hides. The set is re-read every collect, so
    // un-archiving a session brings it back within one refresh.
    const archived = await archivedSessionIds()
    const archivedCount = records.filter(rec => archived.has(rec.header?.id)).length
    if (archivedCount) records = records.filter(rec => !archived.has(rec.header?.id))

    // 价格峰谷分桶/压缩次数来自日志解析。这里**不等待**它：解析 12 个日志
    // （真实环境 13–20MB）要几百毫秒到数秒，而首屏只需要会话行——等它会让
    // 分栏恢复、脉络首屏白等。改为后台单飞任务，跑完 `logVersion` +1，本轮
    // 之后建立的 payload 会在下一次轮询带上数字。
    const statsAtBuild = logVersion

    // Live first: their projection cells are already warm, reads are cheap.
    const ordered = [...records].sort((a, b) => Number(b.live === true) - Number(a.live === true))

    await mapLimited(ordered, async rec => {
      const id = rec.header?.id
      if (!id) return
      const cached = cache.get(id)
      if (cached && Date.now() - cached.at < cfg.cacheTtlMs) {
        return
      }
      const values = await readProjections(rec)
      const dto = toDto(rec, values, projectOf, liveTitle(rec))
      cache.set(id, { at: Date.now(), values, dto })
    }, cfg.coldConcurrency, cfg.coldBudgetMs)
    const tFilled = Date.now()

    // Drop cache entries for sessions that no longer exist: this module lives
    // as long as the window, and deleted sessions would otherwise pin their
    // DTOs for the whole day.
    const alive = new Set(records.map(rec => rec.header?.id).filter(Boolean))
    for (const key of [...cache.keys()]) if (!alive.has(key)) cache.delete(key)

    const sessions = []
    let pending = 0
    for (const rec of records) {
      const id = rec.header?.id
      if (!id) continue
      const hit = cache.get(id)
      if (hit?.dto) sessions.push({ ...hit.dto, project: projectOf(id, rec.header) })
      else {
        pending += 1
        sessions.push({ ...toDto(rec, null, projectOf, liveTitle(rec)), pending: true })
      }
    }

    // A session created but never used is a stub, not a conversation: the
    // native sidebar does not list it either. `blank` comes from the host's own
    // list metadata, so this matches what the shell counts as a real session.
    const stubs = sessions.filter(x => x.blank === true && (x.turns ?? 0) === 0)
    const stubIds = new Set(stubs.map(x => x.id))
    const listed = stubs.length ? sessions.filter(x => !stubIds.has(x.id)) : sessions

    listed.sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1))

    // Project rows must cover every project a session actually resolved to —
    // including ones derived from cwd or the parent chain rather than the
    // Workspace registry — otherwise the filter bar silently loses entries.
    const byTitle = new Map()
    for (const p of projects) {
      byTitle.set(p.title, { ...p, count: 0, derived: false })
    }
    for (const s of listed) {
      let row = byTitle.get(s.project)
      if (!row) {
        row = { id: null, title: s.project, path: null, count: 0, derived: true }
        byTitle.set(s.project, row)
      }
      row.count += 1
    }
    const mergedProjects = [...byTitle.values()]
      .sort((a, b) => b.count - a.count || String(a.title).localeCompare(String(b.title)))

    const sp = projections()
    const cap = {
      contextProjections: Boolean(sp),
      projectionKeys: typeof sp?.summaryKeys === 'function' ? [...sp.summaryKeys()] : [],
      workspaceRegistry: typeof registry()?.list === 'function',
      /** 投影读面：observeSession（0.2.2+，0.3.0 唯一入口）| inspectSession（旧宿主兜底）。 */
      sessionReadFace: typeof ctx.sessionQuery?.observeSession === 'function'
        ? 'observeSession' : 'inspectSession',
      coldPending: pending,
      emptyStubs: stubs.length,
    }

    lastCollectedAt = Date.now()
    // 日志统计若在行已经建好之后才补齐，本轮结果就是「旧数字」：保留 dirty，
    // 让下一次轮询立刻重算（否则要等 45s TTL 过期，客户端会以为统计一直缺）。
    dirty = logVersion !== statsAtBuild

    // 客户端据此决定是否马上补拉，口径见 pendingNow（真缺口，不是「还没数字」）。

    // 日志任务在这里才启动（不是在函数开头）：它和投影读取并行时会在宿主
    // 服务上互卡（实测 reading 永久为真、数字一个也不来）。放在尾部启动，
    // 本轮的行已经建好，下一次轮询就带上统计。
    // 每轮都调度：会话修订号变了（新压缩、新的峰谷用量）也要重算；未变的
    // 会话只花一次 stat，读缓存命中，不做解析。
    scheduleLogStats(records, focusId)


    return {
      version: 1,
      generatedAt: lastCollectedAt,
      thresholds: { warnFactor: cfg.warnFactor, criticalFactor: cfg.criticalFactor },
      pricing: priceBook.info(),
      capabilities: cap,
      stats: {
        // 只报「还差多少会变」这一个数：它是客户端补拉的唯一依据。
        // 不报 reading/age 这类实时状态——payload 会被缓存 45 秒，把某一刻的
        // 瞬时值冻在快照里会让客户端以为任务永远在跑（实测踩过）。
        pending: pendingNow(listed),
        backlog: logBacklog,
        /** 首屏耗时分解（ms）：列表 / 投影读取 / 其余（组行、序列化前）。 */
        ms: {
          list: tListed - tStart,
          projections: tFilled - tListed,
          rows: Date.now() - tFilled,
          total: Date.now() - tStart,
        },
      },
      projects: mergedProjects,
      sessions: listed,
      totals: {
        all: listed.length,
        user: listed.filter(s => s.origin === 'user').length,
        subagent: listed.filter(s => s.origin === 'subagent').length,
        unknownContext: listed.filter(s => !s.contextAvailable).length,
        archived: archivedCount,
      },
    }
  }

  /**
   * How many sessions/cards are still waiting on the log-stat job.
   *
   * Counts only a **real gap**: sessions that have no numbers *and* could still
   * get them (not oversize, no entry in LOG_SPLITS), plus files the per-round
   * budget deferred. Sessions that can never be read must not keep the client
   * polling forever.
   * @param rows - session rows from a payload.
   * @returns pending count.
   */
  function pendingNow(rows) {
    if (!logJob && !logBacklog) return 0
    const uncovered = (rows ?? []).filter(s => s.compactions == null
      && !LOG_SPLITS.has(s.id) && !oversize.has(s.id)).length
    return (logJob ? uncovered : 0) + (logBacklog ?? 0)
  }

  /**
   * Recompute `stats.pending` on a cached payload without recollecting.
   * @param payload - last good payload.
   * @returns payload (or a shallow copy when pending moved).
   */
  function withLivePending(payload) {
    if (!payload) return payload
    const pending = pendingNow(payload.sessions)
    if (pending === payload.stats?.pending) return payload
    return { ...payload, stats: { ...payload.stats, pending } }
  }

  /**
   * Serve one overview request, coalescing concurrent callers onto one collect.
   * @param force - bypass the TTL.
   * @returns overview payload.
   */
  /** Last good payload, served when a collect throws. */
  let lastOverview = null

  function overview(force = false, focusId = null) {
    // focus 请求要保证「正在看的会话」这一轮就被读到，因此绕开 45s 的缓存窗口
    if (!force && !focusId && !dirty && lastCollectedAt > 0 && Date.now() - lastCollectedAt < cfg.cacheTtlMs) {
      // 快照里的 `stats.pending` 是采集那一刻的值。后台任务在这之后才跑完时，
      // 若把旧值原样返回，客户端会按它继续补拉、白跑五轮。这里用当前状态重算
      // 一个轻量副本（只覆盖 stats，不重算行，不动 generatedAt）。
      return Promise.resolve(withLivePending(lastOverview))
    }
    if (inflight && !focusId) return inflight
    inflight = collect(focusId)
      .then(payload => {
        lastOverview = payload
        return payload
      })
      .catch(error => {
        logger.warn?.(`dsh-session-matrix: collect failed: ${error?.stack ?? error}`)
        return lastOverview ?? {
          version: 1,
          generatedAt: Date.now(),
          error: String(error?.message ?? error),
          thresholds: { warnFactor: cfg.warnFactor, criticalFactor: cfg.criticalFactor },
          pricing: priceBook.info(),
          capabilities: { contextProjections: false, projectionKeys: [], workspaceRegistry: false },
          projects: [],
          sessions: [],
          totals: { all: 0, user: 0, subagent: 0, unknownContext: 0 },
        }
      })
      .finally(() => { inflight = null })
    return inflight
  }

  /**
   * Answer one JSON resource read.
   * @param body - JSON-serializable payload.
   * @param status - HTTP status.
   * @returns Fetch response.
   */
  function json(body, status = 200) {
    return new Response(JSON.stringify(body), {
      status,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      },
    })
  }

  /** Bundled prompts. Cached per process, keyed by file mtime: editing the
   *  template takes effect on the next open without restarting the host
   *  （面板的注释承诺「改了模板不重启就生效」，缓存必须兑现它）. */
  const handoffCache = new Map()

  /**
   * Read one bundled handoff prompt and describe it for the panel.
   * @param version - key of `HANDOFF_VERSIONS`.
   * @returns `{ version, text, bytes, hash, placeholders, versions }`.
   */
  async function handoffPrompt(version) {
    const fs = await import('node:fs/promises')
    const { createHash } = await import('node:crypto')
    const file = new URL(HANDOFF_VERSIONS[version], import.meta.url)
    const stat = await fs.stat(file)
    const cached = handoffCache.get(version)
    if (cached && cached.mtimeMs === stat.mtimeMs) return cached
    const text = await fs.readFile(file, 'utf8')
    const entry = {
      version,
      text,
      bytes: Buffer.byteLength(text, 'utf8'),
      // Short digest so a bug report can name the exact prompt it ran.
      hash: createHash('sha256').update(text).digest('hex').slice(0, 12),
      placeholders: HANDOFF_PLACEHOLDERS,
      versions: Object.keys(HANDOFF_VERSIONS),
      mtimeMs: stat.mtimeMs,
    }
    handoffCache.set(version, entry)
    return entry
  }

  // ── Routes ────────────────────────────────────────────────────────────────
  ctx.effect(() => {
    const disposers = []

    // Exact routes must ride the shared /api channel: Connection runs
    // admit(request) before dispatching to them (401 without a token, 403 for a
    // non-owner principal). Registering straight on the web server skips that
    // step entirely, which is how an unauthenticated GET used to return 200.
    // Cordis throws on get() for a service that is not in the inject list, so the
    // probe has to tolerate that rather than assume the service exists.
    let connection = null
    try {
      connection = ctx.get?.('connection') ?? ctx.connection ?? null
    } catch {
      connection = null
    }
    /**
     * Mount one authenticated GET route.
     *
     * There is deliberately no unauthenticated fallback: a webServer exact route
     * matches before the /api prefix and therefore skips Connection admission,
     * which would expose session titles, projects and usage to anything that can
     * reach the port. If Connection is missing the panel loses its API, and that
     * is the correct failure mode.
     */
    const mountGet = (path, handler) => {
      if (typeof connection?.fetch?.register !== 'function') {
        logger.error?.('dsh-session-matrix: connection.fetch unavailable; routes not registered')
        return () => {}
      }
      // The path carries the /api prefix: assertFetchRoute() validates it via
      // endpointFromPath('/api', path), so a bare /session-matrix/... is rejected.
      return connection.fetch.register({
        path,
        methods: ['GET', 'HEAD'],
        requestBody: 'buffered',
        fetch: async request => handler(request),
      })
    }


    // Overview: the whole workbench contract in one read.
    disposers.push(mountGet('/api/session-matrix/overview', async request => {
        const url = new URL(request.url, 'http://localhost')
        const force = url.searchParams.get('refresh') === '1'
        const withProjections = url.searchParams.get('withProjections') === '1'
        // focus=<sessionId>：用户正在看的会话，统计读取免预算、插队到最前
        const focus = url.searchParams.get('focus') || null
        const payload = await overview(force, focus)
        if (withProjections && Array.isArray(payload.sessions)) {
          // Comparison channel for the composition engine: carry dsh-context's
          // own per-category snapshot alongside ours so the two can be diffed.
          payload.sessions = payload.sessions.map(row => ({
            ...row,
            projCurrent: PROJ_CURRENT.get(row.id) ?? null,
            compParts: COMP_PARTS.get(row.id) ?? null,
          }))
        }
        return json(payload)
    }))

    // Reported in capabilities so a bug report can name the exact build, and
    // so an install can be verified from the outside without opening the UI.
    let cachedVersion = null
    const packageVersion = async () => {
      if (cachedVersion) return cachedVersion
      try {
        const fs = await import('node:fs/promises')
        const pkg = JSON.parse(await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'))
        cachedVersion = typeof pkg.version === 'string' ? pkg.version : 'unknown'
      } catch {
        cachedVersion = 'unknown'
      }
      return cachedVersion
    }
    // Capability probe: lets the panel decide what to hide before the first
    // heavy collect finishes.
    disposers.push(mountGet('/api/session-matrix/capabilities', async () => {
        const sp = projections()
        return json({
          version: 1,
          contextProjections: Boolean(sp),
          projectionKeys: typeof sp?.summaryKeys === 'function' ? [...sp.summaryKeys()] : [],
          workspaceRegistry: typeof registry()?.list === 'function',
          sessionReadFace: typeof ctx.sessionQuery?.observeSession === 'function'
            ? 'observeSession' : 'inspectSession',
          dshVersion: ctx.get?.('appBoot')?.version ?? null,
          pluginVersion: await packageVersion(),
          persistenceReads: (() => { try { return Boolean(ctx.get?.('sessionPersistence')?.stat) } catch { return false } })(),
          logSplits: LOG_SPLITS.size,
          logSplitsWithUsage: [...LOG_SPLITS.values()].filter(v => v.peak || v.off).length,
          // A session over the per-file ceiling is never parsed, so the aggregate
          // is incomplete while this is non-zero. Saying so beats a silent cap.
          oversizeSessions: oversize.size,
          logBudget: { maxFiles: cfg.logBudget, maxBytes: cfg.logBudgetBytes, maxFileBytes },
        })
    }))

    // Version probe for the update chip. Cached 6h in the host; the panel polls
    // this at its own cadence (open + every 6h).
    disposers.push(mountGet('/api/session-matrix/version', async () => {
        const current = await packageVersion()
        const info = await latestVersion(current)
        return json({ version: 1, ...info, registry: 'npmjs' })
    }))

    // Handoff prompt: one bundled markdown file per protocol version. The panel
    // fetches it at click time, so editing the prompt never requires touching
    // the browser half — and `hash` lets a bug report name the exact text.
    disposers.push(mountGet('/api/session-matrix/handoff', async request => {
        const url = new URL(request.url, 'http://localhost')
        const version = url.searchParams.get('v') || HANDOFF_DEFAULT
        if (!Object.hasOwn(HANDOFF_VERSIONS, version)) {
          return json({ error: 'unknown version', versions: Object.keys(HANDOFF_VERSIONS) }, 404)
        }
        try {
          return json(await handoffPrompt(version))
        } catch (error) {
          logger.warn?.(`dsh-session-matrix: handoff prompt unreadable: ${error?.message ?? error}`)
          return json({ error: 'prompt unavailable' }, 500)
        }
    }))

    return () => { for (const dispose of disposers) { try { dispose() } catch { /* ignore */ } } }
  }, 'dsh-session-matrix: routes')

  // ── Change signal ────────────────────────────────────────────────────────
  // Any committed session event invalidates the snapshot; the next request
  // re-collects. No timer, no polling from this side.
  ctx.on('session/event', () => { dirty = true })
  ctx.on('session/created', () => { dirty = true })
  ctx.on('session/disposed', () => { dirty = true })

  logger.info?.('dsh-session-matrix: host ready (/api/session-matrix/*)')
}
