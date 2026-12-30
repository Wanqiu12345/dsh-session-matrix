/**
 * DSH Session Matrix — browser half.
 *
 * Two surfaces, and only two:
 *   workspace — one pane per session, showing that session's own transcript
 *               (read through the plugin's host route) plus the metrics that
 *               decide whether it needs attention. "Enter" hands over to the
 *               native conversation, which is where writing happens.
 *               Panes are NOT iframes: the desktop shell only runs preload in
 *               the main frame, so a framed copy of the app hangs forever on
 *               `__DSH_BOOT_READY__` before any plugin can load.
 *   cockpit   — rectangular layered session network + three context modules.
 *
 * All colour, radius and hairline values come from the host theme
 * (`--dsw-alias-*`, `--dsw-radius-*`, `--dsh-hairline-width`). No palette is
 * hardcoded, so light / dark / third-party themes all apply. No glow, no blur:
 * hierarchy comes from spacing, weight and hairlines.
 */

window.__ModuleLoader__.load({
  id: 'dsh-session-matrix',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const API = 'api/session-matrix'

    // 诊断环形缓冲（模块级，跨组件共享）：窗格生命周期的每一次状态变迁都
    // 留痕（最近 80 条）。「新建会话自动退出」在不同环境呈现不同形态，远程
    // 猜测三轮未绝——有了这份留痕，用户复现一次就能定位是哪条链断的。
    // F12 控制台输入 __SMX_DEBUG() 读取；设 __SMX_DEBUG_VERBOSE__ = true
    // 可实时打点。不影响正常路径。
    const SMX_RING = window.__SMX_DEBUG_RING__ ||= []
    const trace = (event, detail = {}) => {
      try {
        SMX_RING.push({ t: new Date().toISOString().slice(11, 19), event, ...detail })
        if (SMX_RING.length > 80) SMX_RING.shift()
        if (window.__SMX_DEBUG_VERBOSE__) console.debug('[smx]', event, detail)
      } catch { /* ignore */ }
    }
    window.__SMX_DEBUG__ ||= () => JSON.parse(JSON.stringify(SMX_RING))

    const T = {
      product: '会话矩阵工作台',
      viewWorkspace: '工作区',
      viewCockpit: '智能体脉络',
      all: '全部',
      search: '搜索会话、模型…',
      sessions: '会话',
      refresh: '刷新',
      previewRisk: '模拟预警',
      restore: '恢复真实值',
      openNative: '在原生界面打开',
      pvReveal: '打开所在文件夹',
      pvRevealing: '正在打开…',
      pvRevealed: '已在文件管理器中显示',
      pvRevealFailed: '无法打开所在文件夹',
      pvRevealNoHost: '当前宿主不支持此操作',
      linkPreview: '链接预览',
      linkPreviewExternal: '在外部浏览器打开',
      linkPreviewHint: '部分网页禁止嵌入显示；若下方空白，请用外部浏览器打开。',
      linkOpenFailed: '无法打开链接，请检查浏览器是否拦截了新标签页',
      linkNative: '这类链接需要在原生界面打开',
      linkNativeAsk: '这类链接要在原生界面打开，需要时点下面的按钮',
      linkUnsupported: '当前环境打不开这个链接，请在原生会话里再试一次',
      pvClose: '关闭',
      pvLoading: '正在读取…',
      pvMore: '加载更多',
      pvLines: ' 行',
      pvPartial: '仅前段',
      pvFailed: '打不开这个文件',
      pvFailedHint: '二进制或超出大小上限的文件，请用「在原生界面打开」。',
      pvBinary: '这是二进制文件，预览层只渲染文本、代码、图片、PDF 和 HTML。',
      pvTooBig: '文件超过了宿主的大小上限，没有整份读取。',
      pvMissing: '文件不存在，可能已被移动或删除。',
      pvNoHost: '当前 DSH 版本没有提供文件读取接口',
      enter: '进入',
      newPane: '分栏',
      removePane: '减少一栏',
      guideReplay: '再看一次新手引导',
      closePane: '关闭',
      pickSession: '从左侧选择一个会话',
      pickSessionHint: '点左侧任一会话，这里直接嵌入它的原生对话；同一个会话只占一个窗格，最多 4 栏',
      newSession: '新建会话',
      newSessionBusy: '正在创建…',
      newSessionTip: '在本面板内打开原生新建页：可以选择工作区和对话模式',
      newSessionFailed: '创建会话失败',
      composition: '上下文构成',
      matrix: '会话概览',
      inspector: '会话详情',
      pickNode: '点击网络中的任一节点查看详情',
      noSession: '当前筛选下没有会话',
      used: '已用',
      capacity: '容量',
      usage: '占用',
      turnsSteps: '轮次 / 步',
      noDaily: '无按日统计',
      parts: '构成明细',
      noParts: '该会话暂无构成数据',
      cost: '预估费用',
      cacheHit: '缓存命中',
      usageTitle: '累计用量与费用',
      tokIn: '累计输入',
      tokOut: '输出',
      tokRead: '缓存读',
      tokWrite: '缓存写',
      requests: '请求',
      zoom: '缩放',
      scopeAll: '全部会话',
      scopePrefix: '范围',
      handoff: '通用交接提示词',
      handoffTitle: '通用交接提示词',
      handoffNote: '只复制，不发送、不改动任何会话',
      handoffTip: '点开看看、改改、复制走。不会替你发送，也不会动任何会话。',
      handoffTip2: '换模型、换 Agent、今天先收工，用得上就来复制。',
      whyTitle: '为什么建议交接',
      howTitle: '怎么用',
      targetTitle: '交接对象',
      scopeSub: '该子代理会话',
      edgesNote: (p, s, c) => `${p} 个项目 · ${s} 个会话 · ${c} 条父子链路 · 0 条跨分支关联（数据源无此关系，不绘制）`,
      levelOk: '正常',
      levelWarn: '注意',
      levelCrit: '临界',
      levelUnknown: '无数据',
      noRisk: '无风险',
      needAttention: '需注意',
      pending: '读取中',
      paneOne: '栏',
      paneCount: '栏',
      loadFail: '数据加载失败',
      loadFailHint: '请确认宿主半边已加载：GET /api/session-matrix/capabilities',
      main: '主会话',
      sub: '子代理',
      hub: '工作台',
      colProject: '项目',
      colSession: '会话',
      colSub: '子代理',
      noTitle: '未命名会话',
      ungrouped: '未归类',
      updateAvailable: '可更新',
      star: '给个 Star',
      starAsk: '用着顺手？给个 Star',
      more: '更多',
      diagnostics: '复制诊断信息',
      guideTitle: '新手引导',
      guide1: '在左侧点一个会话，它就在这里打开',
      guide2: '分栏最多 4 格，用来并排比较会话',
      guide3: '「智能体脉络」看谁生成了谁、哪里快满了',
      guideDismiss: '知道了',
      tour1T: '两个视图',
      tour1B: '「工作区」管会话与分栏；「智能体脉络」看谁生成了谁、哪些会话快满了。',
      tour2T: '会话列表',
      tour2B: '按项目分组，上方可搜索和筛选；点任意一行，就在右侧打开它的原生对话。',
      tour3T: '分栏',
      tour3B: '默认两栏、最多四栏。「分栏」加一栏，「减少一栏」收一栏，左侧数字是当前栏数。',
      tour4T: '会话数与提醒',
      tour4B: '这里是当前筛选下的会话数；「需注意」表示接近该会话自己的压缩点，不是固定百分比。',
      tour5T: '通用交接提示词',
      tour5B: '复制一段提示词，让当前会话把进度写成交接文件再交给新会话；只复制，不发送、不改动任何会话。',
      tour6T: '更多与 Star',
      tour6B: '版本与更新、每日预算、复制诊断信息，以及「再看一次引导」。左边的 ☆ 打开 GitHub 仓库。',
      tourSkip: '跳过',
      tourBack: '上一步',
      tourNext: '下一步',
      tourDone: '完成',
      peak: '峰时 ×2',
      tariffPeak: '峰',
      tariffOff: '谷',
      tariffPeakNow: '当前是峰时价（官方 ×2）',
      tariffOffNow: '当前是谷时价',
      tariffBeijing: '北京时间',
      tariffNextOff: '{t}后进入谷时',
      tariffNextPeak: '{t}后进入峰时',
      tariffCalendarIncomplete: '节假日日历仅覆盖 {years} 年；{year} 年国务院安排尚未收录，峰谷提醒与费用估算不含法定节假日，仅供参考（数据不完整）',
      tariffIn: (h, m) => (h > 0 ? (m ? `${h} 小时 ${m} 分` : `${h} 小时`) : `${m} 分钟`),
      budget: '每日预算',
      budgetOver: '超出每日预算',
    }

    /**
     * 界面文案的英文版。applyLocale() 在注册时整体覆盖 T 的对应键，
     * 未覆盖的键保持中文（深度 tooltip 仍以中文为准，v1 的边界）。
     */
    const EN = {
      product: 'Session Matrix',
      viewWorkspace: 'Workspace',
      viewCockpit: 'Agent Flow',
      all: 'All',
      search: 'Search sessions, models…',
      sessions: 'sessions',
      refresh: 'Refresh',
      previewRisk: 'Simulate alerts',
      restore: 'Restore real values',
      openNative: 'Open in native view',
      pvReveal: 'Show in folder',
      pvRevealing: 'Opening…',
      pvRevealed: 'Shown in file manager',
      pvRevealFailed: 'Could not open the containing folder',
      pvRevealNoHost: 'This host does not support this action',
      linkPreview: 'Link preview',
      linkPreviewExternal: 'Open in browser',
      linkPreviewHint: 'Some sites block embedding; if the page is blank, open it in your browser.',
      linkOpenFailed: 'Could not open the link; allow pop-ups for this site',
      linkNative: 'This link opens in the native view',
      linkNativeAsk: 'This link needs the native view; use the button below if you want it there',
      linkUnsupported: 'This link cannot be opened here; try again in the native session',
      pvClose: 'Close',
      pvLoading: 'Loading…',
      pvMore: 'Load more',
      pvLines: ' lines',
      pvPartial: 'partial',
      pvFailed: 'Could not open this file',
      pvFailedHint: 'Binary or oversized files open best in the native view.',
      pvBinary: 'Binary file. This layer renders text, code, images, PDF and HTML only.',
      pvTooBig: 'The file is larger than the host read cap.',
      pvMissing: 'The file does not exist; it may have been moved or deleted.',
      pvNoHost: 'This DSH build exposes no file-reading API',
      enter: 'Enter',
      newPane: 'Split',
      guideReplay: 'Show the guide again',
      removePane: 'Remove pane',
      paneOne: 'pane',
      paneCount: 'panes',
      composition: 'Context composition',
      usageTitle: 'Lifetime usage & cost',
      cost: 'Est. cost',
      cacheHit: 'Cache hit',
      tokIn: 'Total input',
      tokOut: 'Output',
      tokRead: 'Cache read',
      tokWrite: 'Cache write',
      requests: 'Requests',
      zoom: 'Zoom',
      scopeAll: 'all sessions',
      scopePrefix: 'Scope',
      handoff: 'Handoff prompt',
      handoffTitle: 'Handoff prompt',
      handoffNote: 'Copies only — never sends, never touches a session',
      whyTitle: 'Why hand off',
      howTitle: 'How to use',
      targetTitle: 'Target session',
      levelOk: 'OK',
      levelWarn: 'Watch',
      levelCrit: 'Critical',
      levelUnknown: 'No data',
      noRisk: 'No risk',
      needAttention: 'need attention',
      pending: 'loading',
      loadFail: 'Failed to load',
      loadFailHint: 'Check the host side: GET /api/session-matrix/capabilities',
      main: 'Main',
      sub: 'Subagent',
      hub: 'Workbench',
      colProject: 'Project',
      colSession: 'Session',
      colSub: 'Subagent',
      noTitle: 'Untitled session',
      ungrouped: 'Ungrouped',
      matrixOverview: 'Session overview',
      sessionDetail: 'Session detail',
      updateAvailable: 'update',
      star: 'Star on GitHub',
      starAsk: 'Useful? A star helps others find it',
      more: 'More',
      diagnostics: 'Copy diagnostics',
      guideTitle: 'Getting started',
      guide1: 'Pick a session on the left — it opens right here',
      guide2: 'Split up to 4 panes to compare sessions',
      guide3: 'Agent Flow shows who spawned whom',
      guideDismiss: 'Got it',
      tour1T: 'Two views',
      tour1B: 'Workspace is for sessions and panes; Agent Flow shows who spawned whom and which sessions are filling up.',
      tour2T: 'Session list',
      tour2B: 'Grouped by project, with search and filters above. Click any row to open its native conversation on the right.',
      tour3T: 'Panes',
      tour3B: 'Two panes by default, four at most. Split adds one, Remove pane takes one away; the number on the left is the count.',
      tour4T: 'Sessions and alerts',
      tour4B: 'This is the session count for the current filter. Watch means a session is nearing its own compaction point — not a fixed percentage.',
      tour5T: 'Handoff prompt',
      tour5B: 'Copies a prompt that makes the current session write its state to a handoff file for a new session. Copy only — nothing is sent or changed.',
      tour6T: 'More and Star',
      tour6B: 'Version and updates, daily budget, copy diagnostics, and Show the guide again. The star opens the GitHub repo.',
      tourSkip: 'Skip',
      tourBack: 'Back',
      tourNext: 'Next',
      tourDone: 'Done',
      peak: 'Peak ×2',
      tariffPeak: 'Peak',
      tariffOff: 'Off',
      tariffPeakNow: 'Peak pricing (official 2×)',
      tariffOffNow: 'Off-peak pricing',
      tariffBeijing: 'Beijing time',
      tariffNextOff: 'Off-peak starts in {t}',
      tariffNextPeak: 'Peak starts in {t}',
      tariffCalendarIncomplete: 'Holiday calendar covers {years} only; {year} has no official notice yet, so tariff and cost estimates exclude statutory holidays (incomplete data)',
      tariffIn: (h, m) => (h > 0 ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`),
      budget: 'Daily budget',
      budgetOver: 'above daily budget',
    }
    // 运行时覆盖：apply() 里按宿主语言合并
    const T_EN = EN
    // 模块级引用（apply 时注入）
    let NAV = null
    const REPO = 'https://github.com/Wanqiu12345/dsh-session-matrix'
    const RELEASES = REPO + '/releases/latest'
    const VER = { current: null, latest: null, updateAvailable: null, checkedAt: 0 }

    const PARTS = [
      ['system', '系统提示', 'var(--dsw-alias-chart-system)'],
      ['tools', '工具定义', 'var(--dsw-alias-chart-tools)'],
      ['user', '用户输入', 'var(--dsw-alias-chart-messages)'],
      ['inject', '注入内容', 'var(--dsw-alias-state-done-primary)'],
      ['skill', '技能目录', 'var(--dsw-alias-state-warn-primary)'],
      ['assistant', '助手回复', 'var(--dsw-alias-state-success-primary)'],
      ['tool', '工具返回', 'var(--dsw-alias-label-tertiary)'],
    ]

    const LEVEL_VAR = {
      ok: 'var(--dsw-alias-label-tertiary)',
      warn: 'var(--dsw-alias-state-warn-primary)',
      crit: 'var(--dsw-alias-state-error-primary)',
      unknown: 'var(--dsw-alias-state-idle-primary)',
    }

    const fmt = n => (n == null ? '—'
      : n >= 1e9 ? (n / 1e9).toFixed(2) + 'G'
      : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e8 ? 0 : 2) + 'M'
        : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'k'
          : String(n))

    const pct = r => (r == null ? '—' : (r * 100).toFixed(1) + '%')

    function relTime(ms) {
      if (!ms) return '—'
      const d = (Date.now() - ms) / 1000
      if (d < 90) return '刚刚'
      if (d < 3600) return `${Math.floor(d / 60)} 分钟前`
      if (d < 86400) return `${Math.floor(d / 3600)} 小时前`
      return `${Math.floor(d / 86400)} 天前`
    }

    /** Live-ish pulse factor: recency decays, and each node gets its own phase
     *  so the network never blinks in unison. */
    function activityOf(session, t) {
      const hours = session.updatedAt ? (Date.now() - session.updatedAt) / 3600000 : 999
      const base = hours < 1 ? 1 : hours < 6 ? 0.8 : hours < 24 ? 0.55 : hours < 72 ? 0.32 : 0.14
      let hash = 0
      const id = String(session.id)
      for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) % 997
      return Math.max(0.08, Math.min(1, base * (0.78 + 0.22 * Math.sin(t / 2.1 + hash))))
    }

    const isActive = s => Boolean(s.updatedAt) && Date.now() - s.updatedAt < 2 * 3600000

    /** Threshold factors used only when the host sends none. */
    const DEFAULT_FACTORS = { warnFactor: 0.8, criticalFactor: 0.92 }

    const projName = p => p || T.ungrouped

    const levelOf = s => LEVEL_VAR[s.risk] ?? LEVEL_VAR.unknown

    const levelText = s => (s.risk === 'crit' ? T.levelCrit
      : s.risk === 'warn' ? T.levelWarn
        : s.risk === 'unknown' ? T.levelUnknown : T.levelOk)

    /**
     * Where auto-compaction fires, straight from the host.
     *
     * This used to be recomputed here from `window × 0.8` and a 64K headroom,
     * which drifted from the host the moment the host was corrected to mirror
     * `dsh-compaction-basic` (window − reserved output − 4096). Two copies of
     * one formula is a bug waiting for a release; the panel now renders what
     * the host computed and keeps only the threshold factors on this side.
     * @param session - wire DTO.
     * @returns `{ tokens, ratio, retain }` or null when the host sent none.
     */
    function compactPoint(session) {
      if (!(session?.compactTokens > 0)) return null
      return {
        tokens: session.compactTokens,
        ratio: session.compactRatio ?? session.compactTokens / session.contextWindow,
        retain: session.compactRetain ?? 0,
      }
    }

    /**
     * Pre-warning thresholds for one session: the host's factors applied to the
     * host's compaction point.
     * @param session - wire DTO.
     * @param cfg - `{ warnFactor, criticalFactor }` from the host (optional).
     * @returns `{ warn, crit, point }` — ratios; `point` is null when the
     *          window is unknown (then the documented defaults apply).
     */
    function thresholdsOf(session, cfg) {
      const point = compactPoint(session)
      const wf = cfg?.warnFactor ?? 0.8
      const cf = cfg?.criticalFactor ?? 0.92
      if (!point) return { warn: 0.7, crit: 0.85, point: null }
      return { warn: point.ratio * wf, crit: point.ratio * cf, point }
    }

    /**
     * Risk level as classified by the host, so the graph colour and the DTO
     * never disagree.
     * @param session - wire DTO.
     * @returns `'ok' | 'warn' | 'crit' | 'unknown'`.
     */
    function riskOf(session) {
      return session?.risk ?? 'unknown'
    }

    /**
     * Hover text for any context percentage. Every number is derived from the
     * shipped compressor's formula plus this session's own capacity, so the
     * tooltip never claims a percentage the product would not honour.
     * @param session - wire DTO.
     * @param cfg - thresholds config.
     * @returns multi-line tooltip text.
     */
    function contextHint(session, cfg) {
      const point = compactPoint(session)
      const t = thresholdsOf(session, cfg)
      const lines = [
        '上下文占用 = 已用 / 容量',
        session.contextWindow
          ? `已用 ${fmt(session.total)} / 容量 ${fmt(session.contextWindow)} tokens`
          : '该会话没有上下文数据',
      ]
      // Say where the number came from. The event estimate runs ~1.4× low on
      // Chinese-heavy logs, so a mismatch with DSH's own footer needs an
      // explanation here rather than a silent disagreement.
      if (session.contextSource === 'composed') {
        lines.push('该会话还没有服务端用量样本，已用按会话日志折算估算（4 字符≈1 token），仅供定位，不用于对账依据')
      } else if (session.contextSource && session.contextSource !== 'estimate') {
        lines.push('已用取服务端返回的实际 prompt（含缓存读写），与状态栏一致')
      } else if (session.contextSource === 'estimate') {
        lines.push('该会话还没有服务端用量样本，这里按事件估算，通常偏低')
      }
      if (session.estimatedTotal > 0 && session.total > 0
        && Math.abs(session.total - session.estimatedTotal) > session.total * 0.05) {
        lines.push(`逐事件估算为 ${fmt(session.estimatedTotal)}，比实际低约 `
          + `${Math.round((session.total / session.estimatedTotal - 1) * 100)}%`)
      }
      if (point) {
        lines.push(
          `DSH 会在约 ${pct(point.ratio)}（${fmt(point.tokens)} tokens）自动压缩历史：`
            + '窗口 − 输出预留 − 4K 余量（DSH 宿主自身的压缩点算法）',
          `提醒线按这个点换算：注意 ≥${pct(t.warn)}（${fmt(Math.round(t.warn * session.contextWindow))}），`
            + `临界 ≥${pct(t.crit)}（${fmt(Math.round(t.crit * session.contextWindow))}）`,
          `压缩后只逐字保留最近约 ${fmt(Math.round(point.retain))} tokens，更早的内容换成摘要`,
        )
      }
      if (session.partsSource === 'composed') {
        lines.push('七项构成按会话日志折算估算，仅供定位参考，不作对账依据')
      } else if (session.partsSource === 'breakdown') {
        lines.push('服务端只给了消息总量，没有逐类明细；该总量已整体计入「用户输入」，不代表助手回复或工具返回为 0')
      }
      lines.push('越接近上限，可用的工作记忆越少；建议在临界线之前收尾或另开会话')
      return lines.join('\n')
    }

    /**
     * KV-cache expiry hint: shown when the gap since the last human prompt exceeds
     * the provider's retention window (agent ≈ 3 days, chat ≈ 7 days). All words
     * live here so the badge itself stays one short line next to the context pill.
     * Deliberately plain: short sentences, no jargon, the number first.
     * @param session - panel row (carries cacheGapDays / cacheRetentionDays / presetKind).
     * @returns the preview text (line-per-row, same card style as contextHint).
     */
    function cacheColdHint(session) {
      const days = Math.max(0, Number(session.cacheGapDays) || 0)
      const keep = Number(session.cacheRetentionDays) || 3
      const kind = session.presetKind === 'chat' ? 'Chat' : 'Agent'
      return [
        `距上次对话 ${days >= 10 ? Math.round(days) : days.toFixed(1)} 天`,
        `这个会话是 ${kind} 模式，缓存一般只保留约 ${keep} 天（官方说法：几小时到几天）。`,
        '过期后再发消息：整段上下文按「未命中」重新收费，首字也会变慢。',
        '压缩历史会改写前缀，命中率同样会掉。',
        '这只是提醒，不一定真的失效——发一条短消息试试最准。',
      ].join('\n')
    }

    /** Titles the host may already have replaced with its old placeholder. */
    const LEGACY_PLACEHOLDER = /^(untitled( session)?|未命名会话|新会话)$/i

    /**
     * Titles straight from the client session store.
     *
     * `SessionSummary.displayTitle` is documented as "durable title, project
     * basename, then session id" — the same string the native sidebar shows.
     * Reading it here means the panel is correct even when the host half is an
     * older build that still sends a placeholder.
     * @returns id → title map (empty when the service is unavailable).
     */
    function clientTitles() {
      const map = new Map()
      try {
        const c = window.__SESSION_MATRIX_CTX__
        const svc = c && (typeof c.get === 'function' ? c.get('sessions') : c.sessions)
        const list = svc && svc.list
        // `list` is an observable snapshot whose accessor is not part of any
        // documented plugin contract; accept the common shapes instead of
        // betting the feature on one method name.
        let snap = null
        if (list) {
          if (typeof list.getSnapshot === 'function') snap = list.getSnapshot()
          else if (typeof list.get === 'function') snap = list.get()
          else if (typeof list === 'function') snap = list()
          else if (typeof list === 'object' && 'value' in list) snap = list.value
        }
        const rows = snap?.sessions ?? snap?.entries ?? snap?.items
          ?? snap?.list ?? (Array.isArray(snap) ? snap : [])
        for (const row of rows) {
          const id = row?.id ?? row?.sessionId
          if (!id) continue
          const text = row.displayTitle || row.title
          if (typeof text === 'string' && text.trim()) map.set(String(id), text.trim())
        }
      } catch { /* the store is optional; fall back to host titles */ }
      return map
    }

    /**
     * Resolve one session's display title, preferring a real title over any
     * placeholder, and never repeating the same placeholder for every row.
     * @param session - wire DTO.
     * @param map - client title map.
     * @returns display title.
     */
    function titleOf(session, map) {
      const raw = String(session.title ?? '').trim()
      if (raw && !LEGACY_PLACEHOLDER.test(raw)) return raw
      const fromClient = map?.get(String(session.id))
      if (fromClient && !LEGACY_PLACEHOLDER.test(fromClient)) return fromClient
      const kind = session.origin === 'subagent' ? T.sub : T.sessions
      const tail = String(session.id).replace(/^session-/, '').slice(-4)
      return `${projName(session.project)} · ${kind} ${tail}`
    }

    async function fetchOverview(force, focus) {
      const controller = typeof AbortController === 'function' ? new AbortController() : null
      const timer = controller ? setTimeout(() => controller.abort(), 15000) : 0
      try {
        // focus：用户正在看的会话，服务端会让它的统计读取插队（免预算）。
        const qs = []
        if (force) qs.push('refresh=1')
        if (focus) qs.push(`focus=${encodeURIComponent(focus)}`)
        const res = await fetch(`${API}/overview${qs.length ? '?' + qs.join('&') : ''}`, {
          headers: { accept: 'application/json' },
          signal: controller ? controller.signal : undefined,
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return await res.json()
      } finally {
        if (timer) clearTimeout(timer)
      }
    }

    /* ══════════════════ graph layout ══════════════════
     * Rectangular layered layout, because the panel is wide and short: a radial
     * tree pushes 40 nodes onto one circle and leaves two-thirds of the width
     * empty. Columns are hierarchy depth (workbench → project → session →
     * subagent) and rows are real membership, so every link is a fact from the
     * session header — no "same project" links, no invented delegation edges.
     */

    const COL = { hub: 0.032, project: 0.20, main: 0.50, sub: 0.845 }

    /**
     * One session plus every session that descends from it.
     *
     * Used by the cockpit's scope: selecting a main session must make the
     * bottom-left panel talk about that session *and* the subagents it spawned,
     * otherwise the numbers look frozen when you click around the graph.
     * @param id - root session id.
     * @param sessions - all sessions in view.
     * @returns array of sessions (the root first, then descendants in order).
     */
    function subtreeOf(id, sessions) {
      const byId = new Map(sessions.map(s => [s.id, s]))
      const out = []
      for (const s of sessions) {
        let cursor = s.id
        for (let depth = 0; depth < 24 && cursor; depth += 1) {
          if (cursor === id) { out.push(s); break }
          cursor = byId.get(cursor)?.parentId ?? null
        }
      }
      return out
    }

    function computeGraph(data, filter, w, hgt) {
      const all = data?.sessions ?? []
      const q = String(filter.query ?? '').trim().toLowerCase()
      const hitQuery = s => !q
        || `${s.title ?? ''} ${s.project ?? ''} ${s.model ?? ''}`.toLowerCase().includes(q)
      const shown = all.filter(s => (filter.project === '__all' || s.project === filter.project) && hitQuery(s))

      const byId = new Map(all.map(s => [s.id, s]))
      const mains = shown.filter(s => s.origin !== 'subagent')
      const subs = shown.filter(s => s.origin === 'subagent')
      const mainIds = new Set(mains.map(s => s.id))

      // Attach every subagent to its nearest main ancestor inside the current
      // selection. A subagent whose chain leaves the set stays attached to its
      // project, never to a session it is not actually a child of.
      const childrenOf = new Map()
      for (const sub of subs) {
        let cur = sub.parentId
        let owner = null
        for (let guard = 0; cur && guard < 24; guard += 1) {
          if (mainIds.has(cur)) { owner = cur; break }
          cur = byId.get(cur)?.parentId ?? null
        }
        const key = owner ?? `p:${sub.project}`
        if (!childrenOf.has(key)) childrenOf.set(key, [])
        childrenOf.get(key).push(sub)
      }

      const groups = []
      const groupOf = new Map()
      for (const m of mains) {
        let g = groupOf.get(m.project)
        if (!g) {
          g = { name: m.project, mains: [] }
          groupOf.set(m.project, g)
          groups.push(g)
        }
        g.mains.push(m)
      }
      groups.sort((a, b) => b.mains.length - a.mains.length)
      for (const g of groups) g.mains.sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1))

      // Shared vertical budget. Every node gets a weighted slot in one pass, so
      // a parent and its children stay adjacent without ever overlapping and
      // without leaving the far column empty.
      const top = 30
      const bottom = 16
      const innerH = Math.max(120, hgt - top - bottom)
      const W_MAIN = 1
      const W_SUB = 0.62
      const W_GROUP = 0.7

      const order = []
      for (let gi = 0; gi < groups.length; gi += 1) {
        const g = groups[gi]
        if (gi > 0) order.push({ kind: 'gap' })
        for (const m of g.mains) {
          order.push({ kind: 'main', session: m, project: g.name })
          for (const sub of childrenOf.get(m.id) ?? []) {
            order.push({ kind: 'sub', session: sub, parentId: m.id, project: g.name })
          }
        }
      }

      const units = order.reduce((sum, it) => sum
        + (it.kind === 'gap' ? W_GROUP : it.kind === 'sub' ? W_SUB : W_MAIN), 0)
      const unit = innerH / Math.max(units, 1)
      const unitMain = unit * W_MAIN

      const x = {
        hub: Math.max(20, w * COL.hub),
        project: Math.max(92, w * COL.project),
        main: Math.max(170, w * COL.main),
        sub: Math.min(w - 26, w * COL.sub),
      }

      const nodes = []
      const links = []
      const hub = { id: '__hub__', kind: 'hub', x: x.hub, y: hgt / 2, r: 6 }
      nodes.push(hub)

      const projectRows = new Map()
      let cursor = top
      let mainOrd = 0
      for (const item of order) {
        if (item.kind === 'gap') { cursor += unit * W_GROUP; continue }
        const weight = item.kind === 'sub' ? W_SUB : W_MAIN
        const y = cursor + (unit * weight) / 2
        cursor += unit * weight

        if (item.kind === 'main') {
          const m = item.session
          const node = {
            id: m.id,
            kind: 'main',
            session: m,
            project: item.project,
            ord: mainOrd++,
            x: x.main,
            y,
            r: 4.6 + 3.1 * Math.min(1, m.ratio ?? 0),
            activity: activityOf(m, 0),
            active: isActive(m),
            risk: m.risk,
          }
          nodes.push(node)
          if (!projectRows.has(item.project)) projectRows.set(item.project, [])
          projectRows.get(item.project).push(node)
        } else {
          const sub = item.session
          const node = {
            id: sub.id,
            kind: 'sub',
            session: sub,
            parentId: item.parentId,
            project: item.project,
            x: x.sub,
            y,
            r: 3.3 + 1.4 * Math.min(1, sub.ratio ?? 0),
            activity: activityOf(sub, 1.4),
            active: isActive(sub),
            risk: sub.risk,
          }
          nodes.push(node)
          links.push({
            from: item.parentId,
            to: sub.id,
            kind: 'child',
            activity: node.activity,
            active: node.active,
            risk: sub.risk,
          })
        }
      }

      for (const g of groups) {
        const rows = projectRows.get(g.name) ?? []
        if (!rows.length) continue
        const projectId = `__p__:${g.name}`
        const project = {
          id: projectId,
          kind: 'project',
          name: g.name,
          x: x.project,
          y: rows.reduce((sum, r) => sum + r.y, 0) / rows.length,
          r: 9.5,
          count: rows.length + rows.reduce((sum, r) => sum + (childrenOf.get(r.id)?.length ?? 0), 0),
          ratio: rows.reduce((sum, r) => sum + (r.session.ratio ?? 0), 0) / rows.length,
        }
        nodes.push(project)
        links.push({ from: hub.id, to: projectId, kind: 'root' })
        for (const r of rows) {
          links.push({
            from: projectId,
            to: r.id,
            kind: 'project',
            activity: r.activity,
            active: r.active,
            risk: r.risk,
          })
        }
      }

      // Subagents whose project has no main session in the current selection:
      // anchor them to the project itself rather than dropping them.
      for (const key of [...childrenOf.keys()].filter(k => k.startsWith('p:'))) {
        const name = key.slice(2)
        const projectId = `__p__:${name}`
        let project = nodes.find(nd => nd.id === projectId)
        const orphans = childrenOf.get(key) ?? []
        if (!project) {
          project = {
            id: projectId, kind: 'project', name, x: x.project,
            y: top + innerH / 2, r: 8, count: orphans.length, ratio: null,
          }
          nodes.push(project)
          links.push({ from: hub.id, to: projectId, kind: 'root' })
        }
        orphans.forEach((sub, i) => {
          const node = {
            id: sub.id,
            kind: 'sub',
            session: sub,
            parentId: projectId,
            project: name,
            x: x.sub,
            y: Math.max(top, Math.min(hgt - bottom, project.y + (i - (orphans.length - 1) / 2) * unit * W_SUB)),
            r: 2.4,
            activity: activityOf(sub, 2.1),
            active: isActive(sub),
            risk: sub.risk,
          }
          nodes.push(node)
          links.push({ from: projectId, to: sub.id, kind: 'child', activity: node.activity, active: node.active, risk: sub.risk })
        })
      }

      const nodeById = new Map(nodes.map(nd => [nd.id, nd]))
      return {
        w, hgt, x, nodes, links, nodeById, unitMain,
        projects: groups.length,
        sessions: shown.length,
        edges: links.length,
        parentChild: links.filter(l => l.kind === 'child').length,
      }
    }

    /** Cubic curve with horizontal tangents at both ends: every edge from one
     *  source leaves in the same direction, so siblings bundle visually. */
    function linkPath(a, b) {
      const dx = Math.max(26, Math.abs(b.x - a.x) * 0.42)
      return `M${a.x.toFixed(1)},${a.y.toFixed(1)}C${(a.x + dx).toFixed(1)},${a.y.toFixed(1)} ${(b.x - dx).toFixed(1)},${b.y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`
    }

    /* ══════════════════ styles ══════════════════ */

    const CSS = `
.aw{
  position:relative;
  --aw-hair: var(--dsh-hairline-width, 0.5px);
  --aw-r: var(--dsw-radius-sm, 8px);
  --aw-r-lg: var(--dsw-radius-md, 12px);
  --aw-mono: var(--dsh-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  position:relative;height:100%;display:flex;flex-direction:column;overflow:hidden;
  background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);
  font-family:var(--dsh-font-family-text, -apple-system, "Segoe UI", "Microsoft YaHei", system-ui, sans-serif);
  font-size:13px;line-height:20px;-webkit-font-smoothing:antialiased;
}
.aw *{box-sizing:border-box}
.aw button{font-family:inherit;font-size:13px;line-height:20px;cursor:pointer;border:0;background:none;color:inherit}
.aw input{font-family:inherit;font-size:13px;color:inherit}
.aw-hdr{flex:0 0 auto;display:flex;align-items:center;gap:12px;padding:10px 16px;
  border-bottom:var(--aw-hair) solid var(--dsw-alias-border-l2);min-height:52px;flex-wrap:nowrap;
  container-type:inline-size}
@container (max-width:1240px){.aw-hdr .opt{display:none}}
@container (max-width:1040px){.aw-hdr .aw-hbtn-k{display:none}}
/* 再窄就逐步让位：先去掉标题后缀，再去掉统计，保证顶栏永远一行 */
@container (max-width:760px){.aw-hdr .aw-sub{display:none}}
@container (max-width:640px){.aw-hdr .aw-stat{display:none}}
.aw-title{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;
  white-space:nowrap;min-width:0;flex:0 1 auto;overflow:hidden}
.aw-title .s{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aw-stat{flex:0 0 auto;white-space:nowrap}
.aw-title svg{width:16px;height:16px;flex:0 0 auto;color:var(--dsw-alias-label-secondary)}
.aw-sub{font-size:12.5px;font-weight:400;color:var(--dsw-alias-label-caption)}
.aw-seg{display:flex;gap:2px;flex:0 0 auto;white-space:nowrap;padding:2px;border-radius:var(--aw-r);
  background:var(--dsw-alias-bg-layer-1);border:var(--aw-hair) solid var(--dsw-alias-border-l2)}
.aw-seg button{padding:3px 12px;border-radius:6px;font-size:13px;color:var(--dsw-alias-label-secondary)}
.aw-seg button:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}
.aw-seg button[aria-selected="true"]{background:var(--dsw-alias-bg-layer-3);
  color:var(--dsw-alias-label-primary);font-weight:500}
.aw-grow{flex:1 1 auto;min-width:8px}
.aw-stat{display:flex;align-items:center;gap:12px;font-size:13px;
  color:var(--dsw-alias-label-secondary);white-space:nowrap}
.aw-stat b{font-family:var(--aw-mono);font-weight:500;color:var(--dsw-alias-label-secondary);
  font-variant-numeric:tabular-nums}
.aw-stat .risk{color:color-mix(in oklab, var(--dsw-alias-state-warn-label), var(--dsw-alias-label-primary) 42%)}
.aw-field{display:flex;align-items:center;gap:6px;height:28px;padding:0 9px;
  border:var(--aw-hair) solid var(--dsw-alias-border-l3);border-radius:var(--aw-r);
  background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);font-size:13px}
.aw-field:focus-within{border-color:var(--dsw-alias-border-selected)}
.aw-field input{border:0;outline:0;background:none;padding:0;min-width:0;flex:1;font-size:13px}
/* Sort cycle: one 34px pill instead of a dropdown the rail cannot fit. */
.aw-sort{flex:0 0 auto;height:20px;padding:0 6px;border-radius:10px;font-size:11px;
  background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary);
  display:flex;align-items:center;gap:3px;white-space:nowrap}
.aw-sort:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.aw-field input::placeholder{color:var(--dsw-alias-label-caption)}
.aw-field svg{width:14px;height:14px;flex:0 0 auto}
.aw-btn{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;
  border:var(--aw-hair) solid var(--dsw-alias-border-l3);border-radius:var(--aw-r);
  background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);
  font-size:13px;white-space:nowrap}
.aw-btn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.aw-btn:active{background:var(--dsw-alias-interactive-bg-active)}
.aw-btn svg{width:14px;height:14px;flex:0 0 auto}
/* Emphasis without the brand pair: button-primary-fill resolves to the
   near-white brand colour in dark mode while label-on-color stays #fff, which
   renders white-on-white. A raised layer + primary label is theme-safe. */
.aw-btn.primary{background:var(--dsw-alias-bg-layer-3);
  border-color:var(--dsw-alias-border-l4);color:var(--dsw-alias-label-primary)}
.aw-btn.primary:hover{background:var(--dsw-alias-interactive-bg-hover)}
.aw-btn.ghost{border-color:transparent;background:none}
.aw-btn.ghost:hover{background:var(--dsw-alias-interactive-bg-hover)}
/* 空态新建会话：空窗格里唯一要抢眼的元素。普通 .aw-btn 的 hairline 描边
   和 veil 背景几乎同色，看起来像一行文字；这里用强调色实描 + 抬升层。 */
.aw-newbtn{display:inline-flex;align-items:center;justify-content:center;gap:7px;
  height:40px;padding:0 28px;font-size:13.5px;font-weight:600;white-space:nowrap;
  border:1.5px solid var(--dsw-alias-trajectory-accent);border-radius:var(--aw-r);
  background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);
  box-shadow:0 1px 5px rgba(0,0,0,.10)}
.aw-newbtn svg{width:16px;height:16px;flex:0 0 auto}
.aw-newbtn:hover{background:var(--dsw-alias-interactive-bg-hover)}
.aw-newbtn:active{background:var(--dsw-alias-interactive-bg-active)}
.aw-newbtn:disabled{opacity:.5;cursor:default}
.aw-btn.on{background:var(--dsw-alias-bg-layer-3);border-color:var(--dsw-alias-border-l4);
  color:var(--dsw-alias-label-primary)}
.aw-btn:disabled{opacity:.45;cursor:default}
.aw-dot{width:6px;height:6px;border-radius:50%;flex:0 0 auto}
.aw-main{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;overflow:hidden}

/* ── workspace: session rail + native panes ── */
.aw-ws{flex:1 1 auto;min-height:0;display:grid;
  grid-template-columns:var(--aw-rail,288px) 0 minmax(0,1fr)}
.aw-rail{display:flex;flex-direction:column;min-height:0;overflow:hidden}
.aw-rail-h{flex:0 0 auto;display:flex;flex-direction:column;gap:8px;padding:10px 12px;
  border-bottom:var(--aw-hair) solid var(--dsw-alias-border-l1)}
.aw-chips{display:flex;gap:4px;flex-wrap:wrap}
.aw-chip{height:22px;padding:0 8px;border-radius:11px;font-size:12.5px;
  border:var(--aw-hair) solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-tertiary);
  display:inline-flex;align-items:center;gap:4px;max-width:100%}
.aw-chip:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.aw-chip[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-3);
  border-color:var(--dsw-alias-border-l4);color:var(--dsw-alias-label-primary)}
.aw-chip .n{font-family:var(--aw-mono);font-size:11px;color:var(--dsw-alias-label-caption)}
.aw-rail-list{flex:1 1 auto;min-height:0;overflow:auto;padding:4px 0 12px}
.aw-rg{padding:8px 12px 2px;font-size:12.5px;color:var(--dsw-alias-label-caption);
  display:flex;align-items:center;gap:6px}
.aw-rg .line{flex:1;height:1px;background:var(--dsw-alias-border-l1)}
.aw-ri{display:flex;align-items:center;gap:7px;padding:3px 12px;cursor:pointer;min-width:0}
.aw-ri:hover{background:var(--dsw-alias-interactive-bg-hover)}
.aw-ri[aria-current="true"]{background:var(--dsw-alias-bg-multi-select)}
.aw-ri .st{width:6px;height:6px;border-radius:50%;flex:0 0 auto}
.aw-ri .body{flex:1;min-width:0}
.aw-ri .l1{display:flex;align-items:center;gap:6px;font-size:13px;line-height:16px;
  color:var(--dsw-alias-label-primary)}
.aw-ri .l1 .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aw-ri .l2{display:flex;align-items:center;gap:6px;font-size:11px;line-height:15px;
  color:var(--dsw-alias-label-caption)}
.aw-ri .l2 .bar{flex:0 0 44px;height:3px;border-radius:2px;margin-left:auto;
  background:var(--dsw-alias-border-l1);overflow:hidden}
.aw-ri .l2 .bar i{display:block;height:100%}
.aw-ri .pc{font-family:var(--aw-mono);font-size:11.5px;color:var(--dsw-alias-label-secondary);
  font-variant-numeric:tabular-nums;flex:0 0 auto}
.aw-rnode{display:flex;flex-direction:column;min-width:0}
.aw-ri-sub{padding-left:26px;position:relative}
.aw-ri-sub::before{content:'';position:absolute;left:18px;top:0;bottom:0;width:1px;
  background:var(--dsw-alias-border-l1)}
.aw-ri-sub .l1{font-size:13px;color:var(--dsw-alias-label-secondary)}
.aw-rtoggle{display:flex;align-items:center;gap:6px;padding:1px 12px 5px 28px;
  font-size:12.5px;line-height:16px;color:var(--dsw-alias-label-caption);text-align:left}
.aw-rtoggle:hover{color:var(--dsw-alias-label-secondary)}
.aw-rtoggle .caret{width:0;height:0;display:inline-block;
  border-left:4px solid currentColor;border-top:3.5px solid transparent;
  border-bottom:3.5px solid transparent;transition:transform .14s}
.aw-rtoggle .caret.open{transform:rotate(90deg)}
.aw-grip{position:relative;z-index:3;cursor:col-resize;margin-left:-3px;width:6px;
  background:none;border:0;padding:0}
.aw-grip::after{content:'';position:absolute;inset:0 2px;background:var(--dsw-alias-border-l2);
  transition:background .15s}
.aw-grip:hover::after,.aw-grip[data-drag]{background:var(--dsw-alias-trajectory-accent)}
.aw-pane-wrap{display:flex;flex-direction:column;min-height:0;min-width:0}
.aw-pane-wrap>.aw-toolbar{padding:6px 12px;gap:6px}
.aw-panes{display:grid;flex:1 1 auto;min-height:0;min-width:0;
  grid-template-columns:1fr;gap:0;background:var(--dsw-alias-border-l2)}
/* Track sizes come from inline styles: the dividers are real grid items, so
   the drag ratio maps 1:1 onto the visible layout. */
.aw-pane-slot{min-width:0;min-height:0;display:flex;background:var(--dsw-alias-bg-base)}
.aw-pane-slot>.aw-pane{width:100%}
.aw-split{background:var(--dsw-alias-border-l2);transition:background .12s}
.aw-split[data-split="col"]{cursor:col-resize}
.aw-split[data-split="row"]{cursor:row-resize}
.aw-split:hover{background:var(--dsw-alias-trajectory-accent)}
.aw-pane{position:relative;display:flex;flex-direction:column;min-width:0;min-height:0;
  background:var(--dsw-alias-bg-base)}
.aw-pane-h{position:relative;flex:0 0 auto;height:34px;display:flex;align-items:center;gap:8px;padding:0 10px;
  border-bottom:var(--aw-hair) solid var(--dsw-alias-border-l1);min-width:0;
  background:var(--dsw-alias-bg-layer-1);container-type:inline-size}
.aw-pane-h .t{flex:0 1 auto;min-width:0;max-width:30%;font-size:13px;color:var(--dsw-alias-label-secondary);
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* 注意：不能加 overflow:hidden——占用提示的悬浮卡是 ::after 伪元素，裁掉它
   会让「悬停上下文占用」毫无反应（KV 徽标此前能弹、这个不能弹的原因）。 */
.aw-pane-h .ctx{flex:0 1 auto;min-width:0;font-size:11.5px;color:var(--dsw-alias-label-caption);
  white-space:nowrap;display:inline-flex;align-items:baseline;gap:4px}
.aw-pane-h .ctx .ctxv{font-family:var(--aw-mono);font-size:11.5px;
  color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
/* KV 缓存可能已过期：琥珀色小胶囊；窄分栏下自动只留琥珀点（container query），
   完整解释始终在 tip 预览里。容器查询挂在 .aw-pane 上，见下方 @container。 */
.aw-pane-h .aw-kvcold{flex:0 0 auto;white-space:nowrap;font-size:10.5px;line-height:16px;
  padding:0 6px;border-radius:8px;cursor:help;display:inline-flex;align-items:center;gap:4px;
  color:var(--dsw-alias-state-warn-primary);border:1px solid color-mix(in oklab, var(--dsw-alias-state-warn-primary) 55%, transparent);
  background:color-mix(in oklab, var(--dsw-alias-state-warn-primary) 14%, transparent)}
.aw-pane-h .aw-kvcold .kvd{width:6px;height:6px;border-radius:50%;flex:0 0 auto;
  background:var(--dsw-alias-state-warn-primary)}
.aw-pane-h .aw-kvcold:hover{background:color-mix(in oklab, var(--dsw-alias-state-warn-primary) 24%, transparent)}
/* 窄分栏（ResizeObserver 实测 <620px）：先收起缩放松紧器、再收「占用」标签，
   最后让 KV 文案只留圆点——三档降级，保证永不与任何控件重叠 */
.aw-pane-h[data-narrow="1"] .aw-zoom{display:none}
.aw-pane-h[data-narrow="1"] .ctx .ctxk{display:none}
.aw-pane-h[data-narrow="1"] .t{max-width:40%}
.aw-pane-h[data-narrow="1"] .aw-kvcold .kvtext{display:none}
.aw-pane-h[data-narrow="1"] .aw-kvcold{padding:0 4px}
.aw-pane-h[data-narrow="1"]{gap:6px}
/* 注意：这里不能 overflow:hidden——悬浮预览（[data-tip]::after）是溢出到头部的
   伪元素，裁掉它会让所有提示「悬停无反应」。防止重叠靠上面的三档降级。 */
.aw-pane-h .x{width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;
  border-radius:4px;color:var(--dsw-alias-label-caption)}
.aw-pane-h .x:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.aw-pane-b{flex:1 1 auto;min-height:0;min-width:0;position:relative;
  display:flex;flex-direction:column;overflow:hidden;
  background:var(--dsw-alias-bg-base)}
.aw-zoombox{flex:1 1 auto;min-height:0;min-width:0;overflow:hidden}
.aw-zoom-inner{display:flex;flex-direction:column;min-height:0}
.aw-native{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}
.aw-pane-fallback{flex:1 1 auto;display:flex;flex-direction:column;align-items:center;
  justify-content:center;gap:6px;padding:20px;text-align:center;
  font-size:13px;line-height:18px;color:var(--dsw-alias-label-caption)}
.aw-pane-fallback .sub{font-size:12.5px;opacity:.8}
.aw-pane-h.warn{box-shadow: inset 2px 0 0 var(--dsw-alias-state-warn-primary)}
.aw-pane-h.crit{box-shadow: inset 2px 0 0 var(--dsw-alias-state-error-primary)}
.aw-risk{flex:0 0 auto;font-size:10.5px;line-height:15px;padding:0 5px;border-radius:3px;
  font-weight:600;letter-spacing:.02em}
.aw-risk.warn{color:var(--dsw-alias-state-warn-label);
  background:color-mix(in oklab, var(--dsw-alias-state-warn-primary) 18%, transparent)}
.aw-risk.crit{color:var(--dsw-alias-state-error-label);
  background:color-mix(in oklab, var(--dsw-alias-state-error-primary) 18%, transparent)}
.aw-ro{flex:0 0 auto;font-size:10.5px;line-height:15px;padding:0 5px;border-radius:3px;
  background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-caption);
  border:var(--aw-hair) solid var(--dsw-alias-border-l1)}
.aw-zoom{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);
  display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
.aw-zoom-k{font-size:11px;color:var(--dsw-alias-label-caption);white-space:nowrap}
.aw-zoom-range{-webkit-appearance:none;appearance:none;width:58px;height:14px;
  background:none;cursor:pointer;margin:0}
.aw-zoom-range::-webkit-slider-runnable-track{height:3px;border-radius:2px;
  background:var(--dsw-alias-border-l3)}
.aw-zoom-range::-webkit-slider-thumb{-webkit-appearance:none;width:10px;height:10px;
  margin-top:-3.5px;border-radius:50%;background:var(--dsw-alias-trajectory-accent);
  border:0;box-shadow:0 0 0 1px var(--dsw-alias-bg-base)}
.aw-zoom-range:hover::-webkit-slider-thumb{transform:scale(1.15)}
.aw-zoom-val{font-size:11px;line-height:14px;color:var(--dsw-alias-label-caption);
  font-variant-numeric:tabular-nums;min-width:28px;text-align:right}
/* Narrow panes: drop the words, keep the numbers. A 4-up pane is ~420px, and
   the labels are what push the zoom slider into the context figure. */
@container (max-width:520px){
  .aw-pane-h .ctxk{display:none}
  .aw-zoom-k{display:none}
  .aw-zoom-range{width:46px}
}
@container (max-width:430px){
  .aw-pane-h .t{max-width:24%}
  .aw-pane-h{gap:6px}
  .aw-zoom-val{display:none}
  .aw-zoom-range{width:40px}
}
.aw-veil{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;
  justify-content:center;gap:10px;padding:28px;text-align:center;
  background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:19px}
.aw-veil .big{font-size:13px;color:var(--dsw-alias-label-secondary)}
.aw-veil code{font-family:var(--aw-mono);font-size:12.5px;color:var(--dsw-alias-label-caption);word-break:break-all}
.aw-veil .row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}

/* ── handoff: top-bar entry, hover card, dialog ── */
.aw-hbtn{position:relative;flex:0 0 auto}
.aw-handoff{height:26px;gap:5px}
.aw-pane-sum{flex:1;min-height:0;overflow:auto;padding:16px 18px;display:flex;flex-direction:column;gap:10px;
  font-size:13px;color:var(--dsw-alias-label-secondary);line-height:21px}
.aw-sum-h{font-size:12px;letter-spacing:.04em;color:var(--dsw-alias-label-caption)}
.aw-sum-meta{color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.aw-sum-prompt{padding:8px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);
  color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:19px}
.aw-sum-note{color:var(--dsw-alias-label-caption);font-size:12px;line-height:18px}
.aw-peak{font-style:normal;margin-left:4px;padding:0 4px;border-radius:3px;font-size:10.5px;
  color:var(--dsw-alias-state-warn-label);
  background:color-mix(in oklab, var(--dsw-alias-state-warn-primary) 18%, transparent)}
.aw-over .v{color:var(--dsw-alias-state-warn-label)}
/* 顶栏峰谷提醒：谷绿峰橙，不可点，只承担状态提示 */
.aw-tariff{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;
  height:20px;min-width:24px;padding:0 7px;border-radius:10px;
  font-size:11px;font-weight:600;line-height:20px;cursor:default;
  border:var(--aw-hair) solid color-mix(in oklab, currentColor 45%, transparent)}
.aw-tariff.is-off{color:var(--dsw-alias-state-success-primary,#2f9e44);
  background:color-mix(in oklab, currentColor 12%, transparent)}
.aw-tariff.is-peak{color:var(--dsw-alias-state-warn-primary,#e8590c);
  background:color-mix(in oklab, currentColor 14%, transparent)}
/* 日历未覆盖年份：虚线边框 + 低饱和，明确区别于「完整数据」的峰/谷 */
.aw-tariff.is-unknown{border-style:dashed;opacity:.85}
.aw-prev-mask{position:absolute;inset:0;z-index:90;background:rgba(4,6,10,.45);outline:none;
  display:flex;align-items:center;justify-content:center}
.aw-prev{width:min(1000px,90%);height:84%;max-height:88%;border-radius:12px;overflow:hidden;
  background:var(--dsw-alias-bg-layer-2);border:var(--aw-hair) solid var(--dsw-alias-border-l3);
  box-shadow:0 24px 64px rgba(0,0,0,.45);display:flex;flex-direction:column}
.aw-prev-h{flex:0 0 auto;display:flex;align-items:center;gap:10px;padding:9px 8px 9px 14px;
  border-bottom:var(--aw-hair) solid var(--dsw-alias-border-l1)}
.aw-prev-t{flex:0 1 auto;min-width:0;font-size:12.5px;font-weight:500;
  color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aw-prev-meta{flex:0 0 auto;font-size:11.5px;color:var(--dsw-alias-label-caption);
  font-variant-numeric:tabular-nums}
.aw-prev-x{flex:0 0 auto;width:24px;height:24px;margin-left:auto;padding:0;border:0;border-radius:6px;
  background:transparent;color:var(--dsw-alias-label-secondary);font-size:16px;line-height:1;
  display:flex;align-items:center;justify-content:center;cursor:pointer}
.aw-prev-x:hover{background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary)}
.aw-prev-b{flex:1;min-height:0;position:relative;overflow:hidden;background:var(--dsw-alias-bg-layer-1)}
.aw-prev-f{flex:0 0 auto;display:flex;align-items:center;gap:8px;
  padding:6px 10px 6px 14px;border-top:var(--aw-hair) solid var(--dsw-alias-border-l1)}
.aw-prev-f .aw-btn{height:24px;font-size:12px;color:var(--dsw-alias-label-tertiary);white-space:nowrap}
.aw-prev-path{flex:1;min-width:0;font-size:11.5px;color:var(--dsw-alias-label-caption);
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aw-prev-tip{flex:0 1 auto;max-width:46%;font-size:11.5px;color:var(--dsw-alias-label-secondary);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* 预览正文：文档 / 代码 / 图片 / 内嵌页 */
.aw-pv-body{height:100%;overflow:auto}
.aw-pv-doc{max-width:720px;margin:0 auto;padding:22px 26px 40px;font-size:13px;line-height:1.78;
  color:var(--dsw-alias-label-primary);word-wrap:break-word}
.aw-pv-h{margin:20px 0 8px;font-size:15px;font-weight:600;line-height:1.5}
.aw-pv-doc h1.aw-pv-h{font-size:19px;margin-top:4px}
.aw-pv-doc h2.aw-pv-h{font-size:16.5px}
.aw-pv-p{margin:9px 0}
.aw-pv-list{margin:8px 0;padding-left:20px;display:flex;flex-direction:column;gap:4px}
.aw-pv-quote{margin:10px 0;padding:2px 0 2px 12px;color:var(--dsw-alias-label-secondary);
  border-left:2px solid var(--dsw-alias-border-l3)}
.aw-pv-hr{height:0;margin:18px 0;border:0;border-top:var(--aw-hair) solid var(--dsw-alias-border-l1)}
.aw-pv-ic{padding:1px 4px;border-radius:4px;background:var(--dsw-alias-bg-layer-3);
  font-family:var(--aw-mono);font-size:12px}
.aw-pv-a{color:var(--dsw-alias-trajectory-accent);text-decoration:none}
.aw-pv-a:hover{text-decoration:underline}
.aw-pv-doc del{color:var(--dsw-alias-label-tertiary)}
/* 表格：横向滚动兜住宽表，竖线用发丝线，表头略重 */
.aw-pv-tw{margin:14px 0;overflow-x:auto;border:var(--aw-hair) solid var(--dsw-alias-border-l1);
  border-radius:8px}
.aw-pv-table{border-collapse:collapse;width:100%;font-size:12.5px;line-height:1.6}
.aw-pv-table th,.aw-pv-table td{padding:8px 14px;text-align:left;vertical-align:top;
  border-bottom:var(--aw-hair) solid var(--dsw-alias-border-l1)}
.aw-pv-table tbody tr:last-child td{border-bottom:0}
.aw-pv-table th{font-weight:600;color:var(--dsw-alias-label-primary);
  background:var(--dsw-alias-bg-layer-2);white-space:nowrap}
/* 任务列表与行内图片 */
.aw-pv-task{list-style:none;margin-left:-16px;display:flex;align-items:flex-start;gap:6px}
.aw-pv-check{margin:4px 0 0;accent-color:var(--dsw-alias-trajectory-accent);flex:0 0 auto}
.aw-pv-inline-img{display:block;max-width:100%;margin:10px 0;border-radius:6px;
  border:var(--aw-hair) solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-3)}
.aw-pv-imgph{display:inline-block;padding:1px 6px;border-radius:4px;font-size:12px;
  color:var(--dsw-alias-label-caption);background:var(--dsw-alias-bg-layer-3)}
/* frontmatter：一张安静的小卡片，别喧宾夺主 */
.aw-pv-fm{margin:0 0 16px;padding:10px 14px;border-radius:8px;display:flex;flex-direction:column;gap:4px;
  background:var(--dsw-alias-bg-layer-2);border:var(--aw-hair) solid var(--dsw-alias-border-l1)}
.aw-pv-fm-row{display:flex;gap:10px;font-size:12px;line-height:18px}
.aw-pv-fm-k{flex:0 0 auto;min-width:84px;color:var(--dsw-alias-label-caption);font-family:var(--aw-mono)}
.aw-pv-fm-v{flex:1 1 auto;min-width:0;color:var(--dsw-alias-label-secondary);word-break:break-word}
.aw-pv-pre{position:relative;margin:12px 0;padding:12px 14px;border-radius:8px;overflow:auto;
  background:var(--dsw-alias-bg-layer-2);border:var(--aw-hair) solid var(--dsw-alias-border-l1);
  font-family:var(--aw-mono);font-size:12.5px;line-height:20px}
.aw-pv-pre code{font-family:inherit}
.aw-pv-lang{position:absolute;top:5px;right:10px;font-size:10.5px;letter-spacing:.06em;
  text-transform:uppercase;color:var(--dsw-alias-label-caption)}
.aw-pv-code{height:100%;overflow:auto;display:flex;align-items:flex-start;
  font-family:var(--aw-mono);font-size:12.5px;line-height:20px}
.aw-pv-gutter{flex:0 0 auto;display:flex;flex-direction:column;padding:14px 10px 24px 14px;
  text-align:right;user-select:none;color:var(--dsw-alias-label-caption);
  font-variant-numeric:tabular-nums}
.aw-pv-gutter span{display:block;height:20px;line-height:20px}
.aw-pv-src{flex:1 1 auto;min-width:0;margin:0;padding:14px 18px 24px 2px;white-space:pre;
  tab-size:2;color:var(--dsw-alias-label-primary)}
.aw-pv-plain{padding-left:18px}
/*
 * 语法着色：优先吃宿主 shiki 的 palette（与原生逐色一致、深浅随主题）。
 * 老宿主 / 第三方主题没注入 shiki 时退回主题自己的 --dsw-alias-* 语义色，
 * 这样深色主题不会因为缺 data-ds-dark-theme 而拿到深色文字；最后一层
 * 固定色只服务于没有 DSH 变量的静态页面（离线截图 / 单测）。
 */
.aw-pv-tk-cm{color:var(--shiki-token-comment,var(--dsw-alias-label-caption,#868e96));font-style:italic}
.aw-pv-tk-st{color:var(--shiki-token-string,var(--dsw-alias-state-success-primary,#2f9e44))}
.aw-pv-tk-se{color:var(--shiki-token-string-expression,var(--dsw-alias-state-success-primary,#2b8a3e))}
.aw-pv-tk-cn{color:var(--shiki-token-constant,var(--dsw-alias-chart-messages,#1c7ed6))}
.aw-pv-tk-kw{color:var(--shiki-token-keyword,var(--dsw-alias-state-error-label,#d6336c))}
.aw-pv-tk-pa{color:var(--shiki-token-parameter,var(--dsw-alias-state-warn-primary,#e8590c))}
.aw-pv-tk-fn{color:var(--shiki-token-function,var(--dsw-alias-chart-tools,#6741d9))}
.aw-pv-tk-pu{color:var(--shiki-token-punctuation,var(--dsw-alias-label-secondary,#495057))}
.aw-pv-tk-lk{color:var(--shiki-token-link,var(--dsw-alias-trajectory-accent,#1971c2))}
.aw-pv-pic{height:100%;padding:16px;overflow:auto;display:flex;align-items:center;justify-content:center}
.aw-pv-img{max-width:100%;max-height:100%;object-fit:contain;border-radius:6px;
  background:var(--dsw-alias-bg-layer-3)}
.aw-pv-frame{width:100%;height:100%;border:0;display:block;background:#fff}
.aw-pv-empty{height:100%;padding:24px;display:flex;flex-direction:column;align-items:center;
  justify-content:center;gap:7px;text-align:center}
.aw-pv-empty-t{font-size:13px;color:var(--dsw-alias-label-secondary)}
.aw-pv-empty-d{font-size:12px;color:var(--dsw-alias-label-caption);font-family:var(--aw-mono);
  max-width:520px;word-break:break-all;white-space:pre-wrap;line-height:19px}
.aw-pv-empty-a{font-size:12px;color:var(--dsw-alias-label-tertiary);max-width:420px;line-height:19px}
.aw-tour{position:absolute;inset:0;z-index:80}
.aw-tour-hole{position:absolute;border-radius:10px;pointer-events:none;
  border:1.5px solid var(--dsw-alias-trajectory-accent);
  box-shadow:0 0 0 9999px rgba(4,6,10,.62);
  transition:left .18s ease,top .18s ease,width .18s ease,height .18s ease}
.aw[data-theme="light"] .aw-tour-hole{box-shadow:0 0 0 9999px rgba(15,23,42,.45)}
.aw-tour-card{position:absolute;z-index:2;width:312px;padding:14px 16px;border-radius:12px;
  background:var(--dsw-alias-bg-layer-2);border:var(--aw-hair) solid var(--dsw-alias-border-l3);
  box-shadow:0 18px 48px rgba(0,0,0,.38);display:flex;flex-direction:column;gap:8px}
.aw-tour-h{display:flex;align-items:center;justify-content:space-between;gap:10px;
  font-size:13.5px;font-weight:600;color:var(--dsw-alias-label-primary)}
.aw-tour-n{font-size:12px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.aw-tour-b{font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.aw-tour-f{display:flex;align-items:center;gap:8px;justify-content:flex-end;padding-top:4px}
.aw-tour-f .aw-btn{height:28px}
.aw-link{display:inline-flex;align-items:center;justify-content:center;text-decoration:none;color:inherit}
.aw-upd{height:24px;padding:0 8px;color:var(--dsw-alias-state-warn-label);
  background:color-mix(in oklab, var(--dsw-alias-state-warn-primary) 14%, transparent);
  border-radius:999px;font-size:12.5px;font-variant-numeric:tabular-nums}
.aw-upd:hover{background:color-mix(in oklab, var(--dsw-alias-state-warn-primary) 22%, transparent)}
.aw-more{position:relative;display:flex}
.aw-pop{position:absolute;right:0;top:32px;z-index:30;width:264px;padding:10px 12px;border-radius:10px;
  background:var(--dsw-alias-bg-layer-2);border:var(--aw-hair) solid var(--dsw-alias-border-l3);
  box-shadow:0 10px 30px rgba(0,0,0,.18);display:flex;flex-direction:column;gap:8px;font-size:12.5px}
.aw-pop-row{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--dsw-alias-label-tertiary)}
.aw-pop-row .val{color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}
.aw-pop-row input{height:24px;border-radius:6px;border:var(--aw-hair) solid var(--dsw-alias-border-l2);
  background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:0 6px;font-size:12.5px}
.aw-pop-act{display:flex;flex-direction:column;gap:6px;padding-top:8px;
  border-top:var(--aw-hair) solid var(--dsw-alias-border-l1)}
.aw-pop-act .aw-btn{height:26px;justify-content:center}
.aw-hbtn-dot{position:absolute;top:0;right:0;width:7px;height:7px;border-radius:50%;
  background:var(--dsw-alias-state-warn-primary);box-shadow:0 0 0 2px var(--dsw-alias-bg-base)}
.aw-hbtn-dot.crit{background:var(--dsw-alias-state-error-primary)}
/* Hover explains, click opens. A delay keeps the pointer on its way to the
   refresh button from flashing a card. */
.aw-tip{position:absolute;top:calc(100% + 8px);right:0;width:268px;z-index:30;padding:9px 10px;
  border-radius:7px;border:var(--aw-hair) solid var(--dsw-alias-border-l3);
  background:var(--dsw-alias-bg-layer-2);box-shadow:0 8px 26px rgba(0,0,0,.2);
  font-size:12.5px;line-height:16px;color:var(--dsw-alias-label-secondary);
  opacity:0;pointer-events:none;transition:opacity .12s ease .2s;text-align:left}
.aw-hbtn:hover .aw-tip{opacity:1}
.aw-tip b{display:block;margin-bottom:4px;font-size:13px;color:var(--dsw-alias-label-secondary)}
.aw-tip .sub{margin-top:4px;color:var(--dsw-alias-label-caption)}
/* Instant tooltips. Native title waits ~1s; these open on hover with no
   delay. Only used on elements whose ancestors do not clip overflow. */
[data-tip]{position:relative}
[data-tip]::after{content:attr(data-tip);position:absolute;z-index:60;top:calc(100% + 8px);left:0;
  width:max-content;max-width:320px;padding:8px 10px;border-radius:7px;white-space:pre-line;
  border:var(--aw-hair) solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);
  box-shadow:0 10px 28px rgba(0,0,0,.22);font-size:12.5px;line-height:16px;font-weight:400;
  color:var(--dsw-alias-label-tertiary);text-align:left;opacity:0;pointer-events:none;
  transition:opacity .08s ease}
[data-tip]:hover::after{opacity:1}
[data-tip].tip-r::after{left:auto;right:0}
/* Theme-dependent bits: dust specks and shadows. The rest of the panel uses
   --dsw-alias-* tokens, which already flip with the shell theme. */
.aw{--aw-dust:#ffffff}
.aw[data-theme="light"]{--aw-dust:#5b6472}
/* 小字号一律用 secondary：宿主 light 的 caption（#ADB2B8）在白底只有 2.1:1，
   深色下也只有 3.3–4.3:1——这些位置承载的是数字与标题后缀，必须看清。 */
.aw .aw-sub,.aw .aw-ri .l2,.aw .aw-chip .n,.aw .aw-tip .sub,.aw .aw-rg,
.aw .aw-zoom-k,.aw .aw-zoom-val,.aw .ctxk,.aw .aw-muted{color:var(--dsw-alias-label-secondary)}
.aw[data-theme="light"] .aw-modal{background:rgba(15,23,42,.26)}
.aw[data-theme="light"] .aw-tip{box-shadow:0 10px 28px rgba(15,23,42,.14)}
.aw[data-theme="light"] .aw-modal-c{box-shadow:0 20px 64px rgba(15,23,42,.2)}
/* Narrow headers keep the icon and drop the words. */
@container (max-width:880px){ .aw-hbtn-k{display:none} }
.aw-ver{font-family:var(--aw-mono);font-size:11px;color:var(--dsw-alias-label-caption);
  padding:1px 6px;border-radius:8px;background:var(--dsw-alias-bg-layer-2)}
.aw-modal{position:absolute;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;
  padding:18px;background:rgba(0,0,0,.44);container-type:inline-size}
.aw-modal-c{display:flex;flex-direction:column;width:min(800px,100%);height:min(640px,100%);
  border-radius:10px;border:var(--aw-hair) solid var(--dsw-alias-border-l3);
  background:var(--dsw-alias-bg-layer-1);box-shadow:0 20px 64px rgba(0,0,0,.38);overflow:hidden}
.aw-modal-h{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:11px 14px;
  border-bottom:var(--aw-hair) solid var(--dsw-alias-border-l1)}
.aw-modal-h h2{margin:0;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}
.aw-modal-h .x{margin-left:auto;width:24px;height:24px;border:0;border-radius:5px;cursor:pointer;
  background:none;color:var(--dsw-alias-label-caption);display:flex;align-items:center;justify-content:center}
.aw-modal-h .x:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.aw-modal-b{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:296px minmax(0,1fr)}
.aw-modal-l{overflow:auto;padding:12px 14px;border-right:var(--aw-hair) solid var(--dsw-alias-border-l1)}
.aw-modal-r{display:flex;flex-direction:column;min-width:0;gap:6px;padding:12px 14px}
.aw-modal-r textarea{flex:1 1 auto;min-height:0;width:100%;box-sizing:border-box;resize:none;
  font-family:var(--aw-mono);font-size:12.5px;line-height:17px;padding:8px 10px;border-radius:6px;
  border:var(--aw-hair) solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);
  color:var(--dsw-alias-label-secondary)}
.aw-modal-r .lab{font-size:11.5px;color:var(--dsw-alias-label-caption)}
.aw-modal-f{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:10px 14px;
  border-top:var(--aw-hair) solid var(--dsw-alias-border-l1)}
.aw-fnote{margin-right:auto}
.aw-fnote>div{font-size:11.5px;line-height:15px;color:var(--dsw-alias-label-caption)}
.aw-fnote .sub{color:var(--dsw-alias-label-tertiary)}
.aw-hsec{margin:0 0 4px;font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-secondary)}
.aw-hsec-sub{margin-left:6px;font-weight:400;font-size:11px;color:var(--dsw-alias-label-caption)}
.aw-hp{margin:0 0 10px;font-size:12.5px;line-height:17px;color:var(--dsw-alias-label-tertiary)}
.aw-hp b{color:var(--dsw-alias-label-secondary);font-weight:600}
.aw-hp>div{margin-bottom:5px}
.aw-hp>div:last-child{margin-bottom:0}
.aw-steps>div{margin-bottom:5px}
.aw-hp code{font-family:var(--aw-mono);font-size:11.5px;padding:0 3px;border-radius:3px;
  background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-tertiary)}
.aw-hcard{display:flex;flex-direction:column;gap:4px;width:100%;text-align:left;padding:8px 10px;
  margin-bottom:6px;border-radius:7px;
  border:var(--aw-hair) solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);cursor:pointer}
.aw-hcard:hover{border-color:var(--dsw-alias-border-l3)}
.aw-hcard[aria-pressed="true"]{border-color:var(--dsw-alias-trajectory-accent);background:var(--dsw-alias-bg-multi-select)}
.aw-hcard-h{display:flex;align-items:baseline;gap:6px;min-width:0}
.aw-hcard-h .t{flex:1 1 auto;min-width:0;font-size:13px;color:var(--dsw-alias-label-secondary);
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aw-hcard .tag{flex:0 0 auto;font-size:10.5px;color:var(--dsw-alias-trajectory-accent)}
/* One bar, two facts: the fill is current usage, the tick is where DSH compacts. */
.aw-hcard-bar{position:relative;display:block;height:3px;border-radius:2px;
  background:var(--dsw-alias-bg-layer-3);overflow:hidden}
.aw-hcard-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:2px;opacity:.85}
.aw-hcard-bar em{position:absolute;top:-2px;bottom:-2px;width:1px;
  background:var(--dsw-alias-label-primary);opacity:.45}
.aw-hcard-r{display:flex;align-items:baseline;justify-content:space-between;gap:8px;
  font-family:var(--aw-mono);font-size:11px;color:var(--dsw-alias-label-caption)}
.aw-hcard .d{font-size:11px;color:var(--dsw-alias-label-tertiary)}
/* The two sentences that explain the trade-off; bold + a left rule so they read
   as the conclusion rather than as more body copy. */
.aw-hp-strong{padding:7px 9px;border-radius:0 5px 5px 0;margin:2px 0 7px;
  border-left:2px solid var(--dsw-alias-trajectory-accent);
  background:var(--dsw-alias-bg-layer-2)}
.aw-hp-strong b{font-weight:600;color:var(--dsw-alias-label-primary)}
.aw-rot{display:inline-flex;animation:aw-rot .9s linear infinite}
@keyframes aw-rot{to{transform:rotate(360deg)}}
/* Mini spec sheet: the three lines the panel paints. */
.aw-tbl{display:flex;flex-direction:column;gap:0;margin:2px 0 4px;
  border:var(--aw-hair) solid var(--dsw-alias-border-l2);border-radius:6px;overflow:hidden}
.aw-tbl-h,.aw-tbl-r{display:grid;grid-template-columns:78px minmax(0,1fr);gap:8px;padding:5px 8px}
.aw-tbl-h{font-size:11px;color:var(--dsw-alias-label-caption);
  background:var(--dsw-alias-bg-layer-2);border-bottom:var(--aw-hair) solid var(--dsw-alias-border-l2)}
.aw-tbl-r{font-size:11.5px;line-height:15px;color:var(--dsw-alias-label-tertiary)}
.aw-tbl-r + .aw-tbl-r{border-top:var(--aw-hair) solid var(--dsw-alias-border-l1)}
.aw-tbl-r .n{font-family:var(--aw-mono);color:var(--dsw-alias-label-secondary)}
.aw-tbl-note{margin-bottom:8px;font-size:11px;line-height:14px;color:var(--dsw-alias-label-caption)}
.aw-other{width:100%;margin-top:2px;padding:4px 6px;border-radius:5px;font-size:12.5px;
  border:var(--aw-hair) solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);
  color:var(--dsw-alias-label-secondary)}
@container (max-width:700px){
  .aw-modal-b{grid-template-columns:1fr;grid-template-rows:minmax(0,auto) minmax(0,1fr)}
  .aw-modal-l{border-right:0;border-bottom:var(--aw-hair) solid var(--dsw-alias-border-l1);max-height:44%}
}
@keyframes aw-flash{0%,100%{box-shadow:inset 0 0 0 0 transparent}50%{box-shadow:inset 0 0 0 2px var(--dsw-alias-trajectory-accent)}}
.aw-pane[data-flash="1"]{animation:aw-flash .78s ease-in-out 3}
@media (prefers-reduced-motion: reduce){.aw-pane[data-flash="1"]{animation:none;outline:1px solid var(--dsw-alias-trajectory-accent)}}

/* ── cockpit: canvas + modules ── */
.aw-toolbar{flex:0 0 auto;display:flex;align-items:center;gap:8px;
  padding:8px 16px;border-bottom:var(--aw-hair) solid var(--dsw-alias-border-l2);flex-wrap:wrap}
.aw-canvas{flex:1 1 auto;min-height:0;position:relative;overflow:hidden}
.aw-canvas svg{display:block;width:100%;height:100%}
.aw-node{cursor:pointer}
.aw-node:focus{outline:none}
.aw-breathe{animation:aw-breathe 3.8s ease-in-out infinite}
@keyframes aw-breathe{0%,100%{opacity:.14}50%{opacity:.4}}
.aw-risk-ring{transform-box:fill-box;transform-origin:center;
  animation:aw-risk 2.8s ease-out infinite}
@keyframes aw-risk{0%{transform:scale(1);opacity:.5}70%{transform:scale(2.2);opacity:0}100%{opacity:0}}
.aw-flow{animation:aw-flow linear infinite}
@keyframes aw-flow{to{stroke-dashoffset:-28}}
/* A label the density rules hid becomes readable while its node is hovered.
   Done in CSS on purpose: a React state change here meant re-rendering the
   whole graph (40 nodes, 58 animations) on every pointer move. */
.aw-node .aw-ml-hide{opacity:0}
.aw-node:hover .aw-ml-hide{opacity:1}
@media (prefers-reduced-motion: reduce){
  .aw-breathe,.aw-risk-ring,.aw-flow{animation:none}
}
.aw-legend{display:flex;align-items:center;gap:12px;font-size:12.5px;
  color:var(--dsw-alias-label-caption);white-space:nowrap}
.aw-legend span{display:inline-flex;align-items:center;gap:5px}
.aw-note{position:absolute;right:10px;bottom:10px;font-size:12.5px;padding:2px 6px;
  color:var(--dsw-alias-label-caption);pointer-events:none;text-align:right;max-width:60%;
  background:var(--dsw-alias-bg-base)}
.aw-bot{flex:0 0 auto;display:grid;grid-template-columns:var(--aw-b1,1fr) 8px var(--aw-b2,1.25fr) 8px var(--aw-b3,1.15fr);
  color:var(--dsw-alias-label-secondary);
  border-top:var(--aw-hair) solid var(--dsw-alias-border-l2);height:288px}
.aw-mod{min-width:0;min-height:0;display:flex;flex-direction:column;padding:10px 16px 8px;overflow:hidden}
.aw-mod+.aw-mod{border-left:var(--aw-hair) solid var(--dsw-alias-border-l2)}
.aw-mh{display:flex;align-items:baseline;justify-content:space-between;gap:8px;
  margin-bottom:6px;flex:0 0 auto}
.aw-mh h3{font-size:13px;font-weight:600;color:var(--dsw-alias-label-secondary);margin:0}
.aw-mh span{font-size:12.5px;color:var(--dsw-alias-label-caption);font-family:var(--aw-mono)}
.aw-scope{flex:0 0 auto;margin:-4px 0 6px;font-size:11.5px;line-height:14px;
  color:var(--dsw-alias-label-caption);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aw-mb{flex:1 1 auto;min-height:0;overflow:auto;display:flex;flex-direction:column}
.aw-stack{display:flex;height:6px;border-radius:3px;overflow:hidden;margin-bottom:8px;
  background:var(--dsw-alias-bg-layer-2)}
.aw-stack i{height:100%;transition:width .3s}
.aw-est{color:var(--dsw-alias-label-tertiary);font-size:12.5px;cursor:help;font-style:normal}
.aw-bot-h{width:8px;cursor:col-resize;border-radius:3px}
.aw-bot-h:hover,.aw-bot-h.on{background:var(--dsw-alias-border-l2)}
.aw-comp{display:grid;grid-template-columns:1fr;gap:0;font-size:13px}
/* 单列图例（对齐 dsh-context 的「当前上下文」列表）：色块 · 名称 · token 数 · 占比。
   单列不会在窄面板里挤成一团——之前的双列在 400px 卡片里数值互相压字。 */
.aw-comp .aw-comp-row{display:grid;grid-template-columns:8px minmax(0,1fr) auto 44px;
  align-items:center;gap:6px;line-height:17px;padding:1px 3px;margin:0 -3px;border-radius:4px;
  cursor:pointer;transition:background .12s}
.aw-comp .aw-comp-row:hover{background:var(--dsw-alias-interactive-bg-hover)}
.aw-comp .aw-comp-row[data-on="1"]{background:var(--dsw-alias-bg-multi-select)}
.aw-comp .k{color:var(--dsw-alias-label-tertiary);overflow:hidden;
  text-overflow:ellipsis;white-space:nowrap}
.aw-comp .n{font-family:var(--aw-mono);font-size:11px;color:var(--dsw-alias-label-caption);
  text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.aw-comp .v{font-family:var(--aw-mono);font-size:12.5px;color:var(--dsw-alias-label-secondary);
  font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}
.aw-comp .sw{width:8px;height:8px;border-radius:2px;flex:0 0 auto}
/* 窄卡片里先收起 token 数，只留名称与占比 */
@container (max-width: 320px){
  .aw-comp .aw-comp-row{grid-template-columns:8px minmax(0,1fr) 44px}
  .aw-comp .n{display:none}
}
/* 图例在窄面板下会挤成一团：容器查询退成单列，token 数在更窄时收起 */
.aw-mod{container-type:inline-size}
@container (max-width: 300px){
  .aw-comp{grid-template-columns:1fr}
}
@container (max-width: 230px){
  .aw-comp .v small{display:none}
}
.aw-comp .k{color:var(--dsw-alias-label-tertiary);flex:1;overflow:hidden;
  text-overflow:ellipsis;white-space:nowrap}
.aw-comp .v{font-family:var(--aw-mono);font-size:12.5px;color:var(--dsw-alias-label-secondary);
  font-variant-numeric:tabular-nums}
.aw-comp .sw{width:8px;height:8px;border-radius:2px;flex:0 0 auto}
.aw-ug{display:grid;grid-template-columns:1fr 1fr;gap:1px 12px;font-size:13px}
.aw-ug>div{display:flex;align-items:baseline;gap:6px;min-width:0;line-height:17px}
.aw-ug .k{color:var(--dsw-alias-label-tertiary);flex:1;overflow:hidden;
  text-overflow:ellipsis;white-space:nowrap}
.aw-ug .v{font-family:var(--aw-mono);font-size:13px;color:var(--dsw-alias-label-secondary);
  font-variant-numeric:tabular-nums}
.aw-mb>.aw-sec{display:flex;align-items:baseline;justify-content:space-between;gap:8px;
  margin:10px 0 5px}
.aw-sec-sum{font-family:var(--aw-mono);font-size:11px;color:var(--dsw-alias-label-caption)}
.aw-cap{font-size:12.5px;line-height:17px;color:var(--dsw-alias-label-caption);
  margin-top:auto;padding-top:8px}
.aw-cap b{font-weight:500;color:var(--dsw-alias-label-tertiary);font-family:var(--aw-mono)}
.aw-mx{flex:1;min-height:0;overflow:auto}
.aw-mxh,.aw-row{display:grid;grid-template-columns:minmax(0,1fr) 84px 132px;
  gap:8px;align-items:center;padding:0 6px}
.aw-mxh{position:sticky;top:0;z-index:1;height:22px;font-size:12.5px;
  color:var(--dsw-alias-label-caption);background:var(--dsw-alias-bg-base);
  border-bottom:var(--aw-hair) solid var(--dsw-alias-border-l2);padding-bottom:4px;margin-bottom:2px}
.aw-row{height:26px;border-radius:5px;cursor:pointer;font-size:13px}
.aw-row:hover{background:var(--dsw-alias-interactive-bg-hover)}
.aw-row[aria-selected="true"]{background:var(--dsw-alias-bg-multi-select)}
.aw-row.dim{opacity:.4}
.aw-row .nm{display:flex;align-items:center;gap:5px;min-width:0;
  color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aw-row .nm svg{width:12px;height:12px;flex:0 0 auto;color:var(--dsw-alias-label-caption)}
.aw-row .mdl{color:var(--dsw-alias-label-caption);font-family:var(--aw-mono);font-size:12.5px;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aw-row .bar{height:4px;border-radius:2px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}
.aw-row .bar i{display:block;height:100%}
/* 占用条：6px 圆角轨道 + 等级色填充 + 压缩点刻度（比默认 4px 方条精致，
   刻度用双线小门形，一眼能看出「离压缩点还有多远」） */
.aw-row .occ{display:flex;align-items:center;gap:7px;min-width:0}
.aw-row .occ .bar{flex:1 1 auto;min-width:0;position:relative;height:6px;border-radius:3px;
  background:color-mix(in oklab, var(--dsw-alias-label-tertiary) 16%, transparent);
  box-shadow:inset 0 0 0 1px color-mix(in oklab, var(--dsw-alias-border-l2) 70%, transparent)}
.aw-row .occ .bar i{display:block;height:100%;border-radius:3px;transition:width .2s ease}
.aw-row .occ .bar b{position:absolute;top:-2px;bottom:-2px;width:2px;margin-left:-1px;border-radius:1px;
  background:color-mix(in oklab, var(--dsw-alias-label-primary) 55%, transparent)}
.aw-row .occ .pcnum{flex:0 0 auto;font-family:var(--aw-mono);font-size:12.5px;
  font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);text-align:right;min-width:38px}
.aw-row .pc{text-align:right;font-family:var(--aw-mono);font-size:12.5px;
  font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}
.aw-insp{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:5px;padding-right:2px}
.aw-insp-empty{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:6px;font-size:13px;color:var(--dsw-alias-label-caption);text-align:center}
.aw-insp-empty svg{width:20px;height:20px;opacity:.5}
.aw-it{font-size:13.5px;font-weight:600;line-height:18px;color:var(--dsw-alias-label-primary);flex:0 0 auto}
.aw-im{display:flex;align-items:center;gap:5px;flex-wrap:wrap;font-size:12.5px;
  line-height:15px;color:var(--dsw-alias-label-caption)}
.aw-ig{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px 10px;flex:0 0 auto}
.aw-kv .k{font-size:12.5px;color:var(--dsw-alias-label-caption);line-height:16px}
.aw-kv .v{font-family:var(--aw-mono);font-size:13px;line-height:18px;
  color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}
.aw-kv .v small{font-size:12.5px;color:var(--dsw-alias-label-caption);margin-left:2px}
.aw-sec{font-size:12.5px;font-weight:600;line-height:15px;color:var(--dsw-alias-label-tertiary)}
.aw-muted{font-size:12.5px;color:var(--dsw-alias-label-secondary)}
/* 详情里的「缓存过期」行与小图表 */
.aw-kvcold-insp{font-size:12px;line-height:16px;color:var(--dsw-alias-state-warn-primary);
  background:color-mix(in oklab, var(--dsw-alias-state-warn-primary) 12%, transparent);
  border-radius:4px;padding:2px 6px;cursor:help;flex:0 0 auto}
/* flex:0 0 auto 必须有：.aw-insp 是纵向 flex，内容超长时没有它这张卡会被压成 0 高 */
.aw-spark-svg{width:100%;height:30px;display:block;flex:0 0 auto;margin:2px 0 1px}
.aw-spark{display:flex;align-items:flex-end;gap:2px;height:28px;margin:1px 0 2px;flex:0 0 auto}
.aw-spark i{flex:1 1 0;min-width:2px;border-radius:1px 1px 0 0;opacity:.9;align-self:flex-end}
.aw-spark>div{font-size:12px;color:var(--dsw-alias-label-caption)}
.aw-spark-cap{display:flex;justify-content:space-between;gap:8px;flex:0 0 auto;
  font-size:11.5px;line-height:15px;color:var(--dsw-alias-label-caption)}
/* 底部三栏：费用 / 缓存命中 / 请求。标签小字在上、数值等宽在下，三格对齐 */
.aw-agg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;
  margin-top:6px;padding-top:5px;border-top:var(--aw-hair) solid var(--dsw-alias-border-l1)}
.aw-agg>span{display:flex;flex-direction:column;gap:1px;min-width:0}
.aw-agg em{font-style:normal;font-size:11px;line-height:13px;color:var(--dsw-alias-label-caption);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aw-agg b{font-family:var(--aw-mono);font-weight:500;font-size:12.5px;line-height:16px;
  color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;white-space:nowrap}
.aw-iact{flex:0 0 auto;display:flex;gap:8px;padding-top:4px}
.aw-iact .aw-btn{height:26px}
.aw-iact .aw-btn{flex:1;justify-content:center}
.aw-empty{display:flex;align-items:center;justify-content:center;height:100%;
  font-size:13px;color:var(--dsw-alias-label-caption)}
.aw-diag{width:560px;max-width:88%;max-height:76%;display:flex;flex-direction:column;gap:8px;
  padding:14px 16px;border-radius:12px;background:var(--dsw-alias-bg-layer-2);
  border:var(--aw-hair) solid var(--dsw-alias-border-l3);box-shadow:0 16px 48px rgba(0,0,0,.3)}
.aw-diag-h{display:flex;align-items:center;justify-content:space-between;gap:10px;
  font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}
.aw-diag-n{font-size:12.5px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.aw-diag-a{flex:1;min-height:220px;width:100%;resize:none;border-radius:8px;padding:10px;
  border:var(--aw-hair) solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);
  color:var(--dsw-alias-label-primary);font-family:var(--aw-mono);font-size:12px;line-height:18px}
.aw-toast{position:absolute;left:50%;transform:translateX(-50%);bottom:18px;z-index:20;
  max-width:70%;padding:8px 14px;border-radius:var(--aw-r);
  border:var(--aw-hair) solid var(--dsw-alias-border-l3);
  background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);
  font-size:13px;line-height:18px;box-shadow:0 4px 16px rgba(0,0,0,.18);
  display:flex;align-items:center}
.aw-err{padding:16px;font-size:13px;line-height:20px;color:var(--dsw-alias-state-warn-label)}
.aw-err code{font-family:var(--aw-mono);font-size:12.5px;color:var(--dsw-alias-label-tertiary);
  display:block;margin-top:6px}
@media (max-width:1180px){
  .aw-bot{grid-template-columns:1fr 1fr;height:190px}
  .aw-mod:last-child{display:none}
}
@media (max-width:920px){
  .aw-ws{grid-template-columns:1fr !important;grid-template-rows:minmax(0,38%) minmax(0,1fr)}
  .aw-grip{display:none}
  .aw-rail{border-right:0;border-bottom:var(--aw-hair) solid var(--dsw-alias-border-l2)}
  .aw-bot{grid-template-columns:1fr;height:172px}
  .aw-mod:nth-child(2){display:none}
  .aw-pane+.aw-pane{display:none}
}
`

    /* ══════════════════ icons ══════════════════ */

    function StarIcon({ size = 14 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round',
      }, h('path', { d: 'M8 2.2l1.8 3.7 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4L2.2 6.5l4-.6z' }))
    }
    function MoreIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'currentColor', stroke: 'none' },
        [4, 8, 12].map((cx, i) => h('circle', { key: i, cx, cy: 8, r: 1.2 })))
    }

    function Icon({ name, size = 16 }) {
      const p = {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
      }
      switch (name) {
        case 'network':
          return h('svg', p, [
            h('circle', { key: 'a', cx: 3, cy: 8, r: 1.4, fill: 'currentColor', stroke: 'none' }),
            h('circle', { key: 'b', cx: 8, cy: 4, r: 1.2 }),
            h('circle', { key: 'c', cx: 8, cy: 12, r: 1.2 }),
            h('circle', { key: 'd', cx: 13, cy: 6, r: 1.1 }),
            h('circle', { key: 'e', cx: 13, cy: 11, r: 1.1 }),
            h('path', { key: 'f', d: 'M3 8l5-4M3 8l5 4M8 4l5 2M8 12l5-1' }),
          ])
        case 'chat':
          return h('svg', p, [
            h('path', { key: 'a', d: 'M2.6 3.4h10.8v7.2H7.4L4.4 13v-2.4H2.6z' }),
          ])
        case 'search':
          return h('svg', p, [
            h('circle', { key: 'a', cx: 7, cy: 7, r: 4 }),
            h('path', { key: 'b', d: 'M10 10l3.2 3.2' }),
          ])
        case 'refresh':
          return h('svg', p, [
            h('path', { key: 'a', d: 'M13 8a5 5 0 1 1-1.6-3.7' }),
            h('path', { key: 'b', d: 'M13 2.6v2.6h-2.6' }),
          ])
        case 'enter':
          return h('svg', p, [
            h('path', { key: 'a', d: 'M6 3H3.6v10H6' }),
            h('path', { key: 'b', d: 'M9 5.6L12 8l-3 2.4M12 8H6' }),
          ])
        case 'close':
          return h('svg', p, [h('path', { key: 'a', d: 'M4 4l8 8M12 4l-8 8' })])
        case 'single':
          return h('svg', p, [h('rect', { key: 'a', x: 2.2, y: 3, width: 11.6, height: 10, rx: 1.6 })])
        case 'plus':
          return h('svg', p, h('path', { d: 'M8 3.4v9.2M3.4 8h9.2' }))
        case 'sub':
          return h('svg', p, [
            h('path', { key: 'a', d: 'M4 3v4.4a2 2 0 0 0 2 2h6' }),
            h('path', { key: 'b', d: 'M9.6 7l2.4 2.4L9.6 12' }),
          ])
        // A sheet with an arrow leaving it: "take this elsewhere".
        case 'handoff':
          return h('svg', p, [
            h('path', { key: 'a', d: 'M9.4 2.6H3.4v10.8h7.2V9.2' }),
            h('path', { key: 'b', d: 'M7.6 8.4l5-5M9 3.2h3.8v3.8' }),
          ])
        default:
          return h('svg', p, h('circle', { cx: 8, cy: 8, r: 5 }))
      }
    }

    /* ══════════════════ network ══════════════════ */

    /** Honour the OS "reduce motion" setting: particles are decoration. */
    const REDUCE_MOTION = (() => {
      try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false }
    })()

    function Network({ graph, selected, onSelect, onProject, pinned }) {
      const pinnedSet = React.useMemo(() => new Set(pinned ?? []), [pinned])
      // 子代理标签按真实 y 坐标避让：布局在窄高度下会把节点压得更紧，
      // 固定「每隔一个」仍会叠字。这里从上一个可见标签量距离，保证至少 12px。
      // 画布按容器等比缩放，viewBox 单位 ≠ 屏幕像素。先量出真实缩放，
      // 再按 16 屏幕像素（10.5px 标签的行高）折算成画布单位。
      const svgRef = React.useRef(null)
      const [svgScale, setSvgScale] = React.useState(1)
      React.useEffect(() => {
        const el = svgRef.current
        if (!el) return undefined
        const read = () => {
          const box = el.getBoundingClientRect()
          const vb = el.viewBox?.baseVal?.height || graph?.hgt || 0
          if (box.height > 0 && vb > 0) setSvgScale(box.height / vb)
        }
        read()
        let ro = null
        try { ro = new ResizeObserver(read); ro.observe(el) } catch { /* older engine */ }
        return () => { try { ro?.disconnect() } catch { /* ignore */ } }
      }, [graph?.hgt])
      const subLabelSet = React.useMemo(() => {
        const set = new Set()
        const rows = (graph?.nodes ?? []).filter(nd => nd.kind === 'sub').sort((a, b) => a.y - b.y)
        const minGap = Math.max(10, 16 / (svgScale || 1))
        let last = -Infinity
        for (const nd of rows) {
          if (nd.y - last >= minGap) { set.add(nd.id); last = nd.y }
        }
        return set
      }, [graph, svgScale])
      if (!graph) return null
      if (!graph.sessions) {
        return h('div', { className: 'aw-canvas' },
          h('div', { className: 'aw-empty' }, T.noSession))
      }
      const { w, hgt, nodes, links, x } = graph
      const selNode = selected ? nodes.find(nd => nd.id === selected) : null
      const selPath = new Set()
      if (selNode) {
        selPath.add(selNode.id)
        let cur = selNode
        for (let i = 0; i < 4 && cur; i += 1) {
          const up = cur.kind === 'sub' ? cur.parentId
            : cur.kind === 'main' ? `__p__:${cur.session.project}`
              : cur.kind === 'project' ? '__hub__' : null
          if (!up) break
          selPath.add(up)
          cur = graph.nodeById.get(up)
        }
      }
      const dimmed = nd => Boolean(selNode) && !selPath.has(nd.id)
      // Selecting a main session also lights up its own subagents: that is the
      // one moment where their titles are guaranteed to fit, because the
      // density rules never hide a child of the selected node.
      const selKids = new Set()
      if (selNode?.kind === 'main') {
        for (const lk of links) {
          if (lk.kind === 'child' && lk.from === selNode.id) {
            selKids.add(lk.to)
            selPath.add(lk.to)
          }
        }
      }

      const guides = [
        { at: x.project, label: T.colProject, anchor: 'end' },
        { at: x.main, label: T.colSession, anchor: 'start' },
        { at: x.sub - 14, label: T.colSub, anchor: 'start' },
      ]

      return h('div', { className: 'aw-canvas' }, [
        h('svg', { key: 'svg', ref: svgRef, viewBox: `0 0 ${w} ${hgt}`, preserveAspectRatio: 'xMidYMid meet' }, [
          h('g', { key: 'grid' },
            guides.map((gd, i) => h('g', { key: i }, [
              h('line', {
                key: 'l',
                x1: gd.at, y1: 26, x2: gd.at, y2: hgt - 10,
                stroke: 'var(--dsw-alias-border-l1)', strokeWidth: 1, strokeDasharray: '2 6',
              }),
              h('text', {
                key: 't',
                x: gd.anchor === 'end' ? gd.at - 8 : gd.at + 8,
                y: 16,
                textAnchor: gd.anchor,
                fontSize: 10.5,
                fill: 'var(--dsw-alias-label-caption)',
                letterSpacing: '0.08em',
              }, gd.label),
            ])),
            h('text', {
              key: 'hub',
              x: x.hub, y: 16, fontSize: 10.5,
              fill: 'var(--dsw-alias-label-caption)', letterSpacing: '0.08em',
            }, T.hub),
          ),

          h('g', { key: 'links' },
            links.map((lk, i) => {
              const a = graph.nodeById.get(lk.from)
              const b = graph.nodeById.get(lk.to)
              if (!a || !b) return null
              const on = selPath.has(lk.from) && selPath.has(lk.to)
              const dim = Boolean(selNode) && !on
              const base = lk.kind === 'root' ? 0.34 : lk.kind === 'project' ? 0.24 : 0.2
              const width = lk.kind === 'root' ? 1.3 : lk.kind === 'project' ? 1 : 0.85
              const d = linkPath(a, b)
              // Particles ride only the links that end at a session currently
              // loaded in a workspace pane: the cockpit then shows "these are
              // the ones I am watching", not 40 identical animations.
              const traced = pinnedSet.has(lk.to)
              const pathId = `aw-lp-${i}`
              // Traffic, not decoration: the old 2.2–4.2s crawl read as a slow
              // drift. Four dots on a link the user is watching, two on a
              // subagent link, all at roughly twice the old speed.
              const speed = Math.max(0.95, 1.9 - (lk.activity ?? 0) * 0.9)
              const dots = lk.kind === 'child' ? 2 : 4
              const rDot = lk.kind === 'child' ? 1.8 : 2.6
              return h('g', { key: `${lk.from}>${lk.to}:${i}`, opacity: dim ? 0.18 : 1 }, [
                lk.kind !== 'child' ? h('path', {
                  key: 'glow',
                  d, fill: 'none',
                  stroke: on ? 'var(--dsw-alias-trajectory-accent)' : 'var(--dsw-alias-label-tertiary)',
                  strokeWidth: on ? 4.5 : 3.4,
                  strokeOpacity: on ? 0.16 : 0.07,
                  strokeLinecap: 'round',
                }) : null,
                h('path', {
                  key: 'p',
                  id: pathId,
                  d, fill: 'none',
                  stroke: on ? 'var(--dsw-alias-trajectory-accent)' : 'var(--dsw-alias-label-tertiary)',
                  strokeWidth: on ? 1.7 : width,
                  strokeOpacity: on ? 0.9 : base + (lk.activity ?? 0) * 0.22,
                  strokeLinecap: 'round',
                }),
                traced && !REDUCE_MOTION ? h('g', { key: 'pt' },
                  Array.from({ length: dots }, (_, d) => {
                    const tint = lk.risk === 'crit' ? 'var(--dsw-alias-state-error-primary)'
                      : lk.risk === 'warn' ? 'var(--dsw-alias-state-warn-primary)'
                        : 'var(--dsw-alias-trajectory-accent)'
                    return h('g', { key: `p${d}` }, [
                      // Halo + core: a 2.6px dot on a 1px line is easy to miss,
                      // a soft 6px glow travelling with it is not.
                      h('circle', { key: 'h', r: rDot * 2.4, fill: tint, opacity: 0.16 }),
                      h('circle', { key: 'c', r: rDot, fill: tint, opacity: on ? 1 : 0.85 }),
                      h('animateMotion', {
                        key: 'm',
                        dur: `${speed.toFixed(2)}s`,
                        begin: `${((d / dots) * speed).toFixed(2)}s`,
                        repeatCount: 'indefinite',
                        rotate: 'auto',
                      }, h('mpath', { key: 'mp', href: `#${pathId}`, xlinkHref: `#${pathId}` })),
                    ])
                  })) : null,
                !traced && !REDUCE_MOTION ? h('g', { key: 'dust' },
                  // Faint dust on every idle link. The graph sits on an empty
                  // background, so twenty dead grey curves read as a wireframe;
                  // a couple of slow white specks make it look alive without
                  // competing with the coloured traffic on the watched panes.
                  Array.from({ length: lk.kind === 'child' ? 1 : 2 }, (_, d) => {
                    const drift = 7.5 + ((i + d * 3) % 5) * 1.3
                    return h('g', { key: `d${d}` }, [
                      h('circle', { key: 'h', r: 2.4, fill: 'var(--aw-dust)', opacity: 0.14 }),
                      h('circle', { key: 'c', r: 1.15, fill: 'var(--aw-dust)', opacity: 0.5 }),
                      h('animateMotion', {
                        key: 'm',
                        dur: `${drift.toFixed(2)}s`,
                        begin: `${((d / 2) * drift + (i % 3) * 0.6).toFixed(2)}s`,
                        repeatCount: 'indefinite',
                      }, h('mpath', { key: 'mp', href: `#${pathId}`, xlinkHref: `#${pathId}` })),
                    ])
                  })) : null,
                // Flow only where the target session has real recent activity.
                lk.active && lk.kind !== 'root' ? h('path', {
                  key: 'f',
                  d, fill: 'none',
                  stroke: lk.risk === 'crit' ? 'var(--dsw-alias-state-error-primary)'
                    : lk.risk === 'warn' ? 'var(--dsw-alias-state-warn-primary)' : 'var(--dsw-alias-trajectory-accent)',
                  strokeWidth: on ? 2 : 1.2,
                  strokeOpacity: on ? 0.85 : 0.55,
                  strokeLinecap: 'round',
                  strokeDasharray: '2 11',
                  className: 'aw-flow',
                  style: { animationDuration: `${(2.1 - (lk.activity ?? 0) * 0.9).toFixed(2)}s` },
                }) : null,
              ].filter(Boolean))
            }),
          ),

          h('g', { key: 'nodes' },
            nodes.map(nd => {
              const dim = dimmed(nd)
              const isSel = selected === nd.id
              const isHub = nd.kind === 'hub'
              const isProject = nd.kind === 'project'
              const color = isHub || isProject
                ? 'var(--dsw-alias-label-secondary)'
                : levelOf(nd.session)
              const riskVar = nd.risk === 'crit' ? 'var(--dsw-alias-state-error-primary)'
                : nd.risk === 'warn' ? 'var(--dsw-alias-state-warn-primary)' : null
              // 根节点没有 session：不能落到「未命名会话」，那是给真·无标题会话的
              const label = isHub ? T.hub : (nd.session?.title || T.noTitle)
              // Vertical room decides how many titles fit: a subagent row is
              // 0.62 of a main one, so the two columns get separate budgets.
              // 1 = every row, 2 = every other row, 0 = only on demand.
              const rowH = graph.unitMain ?? 20
              const dense = rowH < 13
              // When a main session is selected its subagents are the subject,
              // so they take priority over the rest of the column.
              const focus = selKids.size > 0
              // 聚焦（选中某个主会话）只改变“谁优先”，不豁免间距：
              // 10 个子代理全亮会直接叠成一团，仍然按避让集合来。
              const subLabel = isSel
                || (subLabelSet.has(nd.id) && (!focus || selKids.has(nd.id)))
              const showLabel = isProject
                || (nd.kind === 'main'
                  && (!dense || isSel || nd.risk !== 'ok' || (nd.ord ?? 0) % 2 === 0))
                // A subagent title is the only thing that explains that
                // column, so show it whenever it fits and on demand (hover /
                // select) when it does not. Risk deliberately does not force it
                // here: at 10px rows the forced labels collide, and the red
                // ring already says it.
                || (nd.kind === 'sub' && subLabel)
              const maxChars = nd.kind === 'sub' ? 12 : 17

              const clickable = Boolean(nd.session) || isHub || isProject
              return h('g', {
                key: nd.id,
                className: 'aw-node',
                role: clickable ? 'button' : undefined,
                tabIndex: clickable ? 0 : undefined,
                style: clickable ? { cursor: 'pointer' } : undefined,
                'aria-label': nd.session ? `${label} · ${pct(nd.session.ratio)}`
                  : isHub ? '工作台：显示全部项目' : `${nd.name}：只看该项目`,
                opacity: dim ? 0.34 : 1,
                onClick: () => {
                  if (nd.session) { onSelect(isSel ? null : nd.session.id); return }
                  if (isHub) { onSelect(null); onProject('__all'); return }
                  if (isProject) { onSelect(null); onProject(nd.name) }
                },
                onKeyDown: ev => {
                  if (!nd.session && !isHub && !isProject) return
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault()
                    if (nd.session) onSelect(isSel ? null : nd.session.id)
                    else if (isHub) { onSelect(null); onProject('__all') }
                    else { onSelect(null); onProject(nd.name) }
                  }
                },
              }, [
                !isHub && !isProject ? h('circle', {
                  key: 'soft',
                  cx: nd.x, cy: nd.y, r: nd.r * 2.9,
                  fill: levelOf(nd.session),
                  fillOpacity: 0.07 + (nd.active ? 0.05 : 0),
                }) : null,

                nd.active && !isHub ? h('circle', {
                  key: 'halo',
                  cx: nd.x, cy: nd.y, r: nd.r * 2.6,
                  fill: riskVar ?? 'var(--dsw-alias-trajectory-accent)',
                  className: 'aw-breathe',
                  style: { animationDelay: `${((nd.x + nd.y) % 24) / 10}s` },
                }) : null,

                riskVar ? h('circle', {
                  key: 'risk',
                  cx: nd.x, cy: nd.y, r: nd.r,
                  fill: 'none', stroke: riskVar, strokeWidth: 1.2,
                  className: 'aw-risk-ring',
                }) : null,

                h('circle', {
                  key: 'core',
                  cx: nd.x, cy: nd.y, r: isSel ? nd.r + 2.5 : nd.r,
                  fill: isProject ? 'var(--dsw-alias-bg-layer-3)' : (riskVar ? 'var(--dsw-alias-bg-base)' : color),
                  fillOpacity: isProject ? 1 : (riskVar ? 0.95 : (isHub ? 1 : 0.88 + 0.12 * (nd.activity ?? 0.4))),
                  stroke: isSel ? 'var(--dsw-alias-trajectory-accent)'
                    : isProject ? 'var(--dsw-alias-border-l4)' : (riskVar ?? 'none'),
                  strokeWidth: isSel ? 2 : (isProject ? 1.2 : 1),
                }),

                isProject ? h('text', {
                  key: 'pl',
                  x: nd.x - nd.r - 10, y: nd.y,
                  textAnchor: 'end', dominantBaseline: 'middle',
                  fontSize: 12, fontWeight: 600,
                  fill: isSel ? 'var(--dsw-alias-trajectory-accent)' : 'var(--dsw-alias-label-primary)',
                  stroke: 'var(--dsw-alias-bg-base)', strokeWidth: 3,
                  paintOrder: 'stroke', strokeLinejoin: 'round',
                }, nd.name) : null,

                isProject ? h('text', {
                  key: 'pn',
                  x: nd.x - nd.r - 10, y: nd.y + 14,
                  textAnchor: 'end', fontSize: 10.5,
                  fill: 'var(--dsw-alias-label-caption)',
                  stroke: 'var(--dsw-alias-bg-base)', strokeWidth: 3,
                  paintOrder: 'stroke', strokeLinejoin: 'round',
                }, `${nd.count} 个会话`) : null,

                // Usage ring: the percentage is a ring around the dot, so the
                // label stays one line and 16 rows still fit without touching.
                nd.kind === 'main' && nd.session.ratio != null ? (() => {
                  const c = 2 * Math.PI * (nd.r + 3)
                  return h('circle', {
                    key: 'ring',
                    cx: nd.x, cy: nd.y, r: nd.r + 3,
                    fill: 'none',
                    stroke: levelOf(nd.session),
                    strokeWidth: 1.3,
                    strokeDasharray: `${(Math.min(1, nd.session.ratio) * c).toFixed(2)} ${c.toFixed(2)}`,
                    strokeLinecap: 'round',
                    transform: `rotate(-90 ${nd.x} ${nd.y})`,
                    opacity: 0.9,
                  })
                })() : null,

                // Rendered even when the density rules hide it: a hover that
                // toggled React state used to re-render all 40 nodes and 58
                // SMIL animations on every pointer move, which is what made the
                // cockpit feel sticky. CSS does the reveal now.
                !isProject ? h('g', {
                  key: 'ml',
                  className: showLabel ? 'aw-ml' : 'aw-ml aw-ml-hide',
                }, [
                  h('text', {
                    key: 't',
                    x: nd.x - nd.r - (nd.kind === 'sub' ? 6 : 8), y: nd.y,
                    textAnchor: 'end', dominantBaseline: 'middle',
                    fontSize: nd.kind === 'sub' ? 10.5 : 11.5,
                    fill: isSel ? 'var(--dsw-alias-trajectory-accent)'
                      : dim ? 'var(--dsw-alias-label-caption)'
                        : nd.kind === 'sub' ? 'var(--dsw-alias-label-tertiary)'
                          : 'var(--dsw-alias-label-secondary)',
                    stroke: 'var(--dsw-alias-bg-base)', strokeWidth: 3,
                    paintOrder: 'stroke', strokeLinejoin: 'round',
                  }, label.length > maxChars ? label.slice(0, maxChars) + '…' : label),
                  // The percentage sits to the right of the dot, where the
                  // subagent column has no room left.
                  isSel && nd.kind !== 'sub' ? h('text', {
                    key: 'p',
                    x: nd.x + nd.r + 8, y: nd.y,
                    textAnchor: 'start', dominantBaseline: 'middle',
                    fontSize: 10.5,
                    fontFamily: 'var(--aw-mono)',
                    fill: levelOf(nd.session),
                    stroke: 'var(--dsw-alias-bg-base)', strokeWidth: 3,
                    paintOrder: 'stroke', strokeLinejoin: 'round',
                  }, pct(nd.session.ratio)) : null,
                ].filter(Boolean)) : null,

                isHub ? h('title', { key: 'tt' }, '工作台 · 点击显示全部项目') : null,
                isProject ? h('title', { key: 'tt' },
                  `${nd.name} · ${nd.count} 个会话 · 点击只看该项目`) : null,
                nd.session ? h('title', { key: 'tt' },
                  `${label}\n${nd.session.project} · ${nd.session.origin === 'subagent' ? T.sub : T.main}`
                  + `\n${nd.session.model ?? '模型未知'} · 占用 ${pct(nd.session.ratio)}`
                  + `\n${fmt(nd.session.total)} / ${nd.session.contextWindow ? fmt(nd.session.contextWindow) : '未知'} tok`
                  + `\n最近活动 ${relTime(nd.session.updatedAt)}`) : null,
              ].filter(Boolean))
            }),
          ),
        ]),

        h('div', {
          key: 'nt',
          className: 'aw-note',
          title: T.edgesNote(graph.projects, graph.sessions, graph.parentChild),
        }, `${graph.sessions} 会话 · ${graph.parentChild} 条父子链路 · 0 条跨分支关联`),
      ])
    }

    /**
     * The graph is the most expensive thing in the panel — ~40 nodes and ~60 SMIL
     * animations. Re-rendering it on unrelated state (a toast, a poll) restarts
     * those animations and drops frames, so skip the render unless the layout,
     * the selection or the pinned panes actually changed.
     */
    const NetworkMemo = React.memo(Network, (a, b) => a.graph === b.graph
      && a.selected === b.selected
      && a.pinned.length === b.pinned.length
      && a.pinned.every((v, i) => v === b.pinned[i]))

    /* ══════════════════ bottom modules ══════════════════ */

    /** Sum one numeric field across a session's daily activity rows. */
    function activitySum(session, field) {
      let sum = 0
      for (const day of Object.values(session.activityDays ?? {})) {
        const v = day?.[field]
        if (typeof v === 'number' && Number.isFinite(v)) sum += v
      }
      return sum
    }

    /** `$0.0042` — small amounts need more decimals than a total. */
    /**
     * Friendly model names.
     *
     * `deepseek-flash` is the **current** API id and serves V4.1-Flash;
     * `deepseek-v4-flash` is the old name of the same model (still accepted, and
     * priced identically), so both read as V4.1 Flash. The raw id stays in the
     * tooltip for anyone who needs to check.
     */
    const MODEL_LABEL = {
      'deepseek-flash': 'V4.1 Flash',
      'deepseek-v4-flash': 'V4.1 Flash 旧名',
      'deepseek-v4.1-flash': 'V4.1 Flash',
      'deepseek-v4-pro': 'V4 Pro',
      'deepseek-chat': 'V3.2 Chat',
      'deepseek-reasoner': 'V3.2 Reasoner',
    }
    // Grouping key: the old id belongs to the same model, so the caption adds
    // them up instead of listing the same model twice.
    const MODEL_KEY = { 'deepseek-v4-flash': 'deepseek-flash', 'deepseek-v4.1-flash': 'deepseek-flash' }
    /** Sort modes for the session rail, in cycle order. */
    const SORT = [
      ['ratio', '占用'],
      ['recent', '最近'],
      ['cost', '费用'],
    ]
    const sortLabel = key => SORT.find(x => x[0] === key)?.[1] ?? '占用'

    const modelKey = m => (m == null ? '—' : (MODEL_KEY[m] ?? m))
    const modelLabel = m => (m == null ? '—' : (MODEL_LABEL[m] ?? String(m).replace(/^deepseek-/, '')))

    /**
     * Money in CNY.
     *
     * The host prices DeepSeek's own models from the official CNY list and only
     * falls back to models.dev (USD) for third-party routes, so this is the same
     * number the official pricing page implies — dollars here made the panel
     * disagree with every other DSH cost readout by 6.7×.
     */
    const cny = v => (v == null || !Number.isFinite(v) ? '—'
      : v >= 100 ? `¥${v.toFixed(0)}`
        : v >= 1 ? `¥${v.toFixed(2)}`
          : v >= 0.01 ? `¥${v.toFixed(3)}`
            : `¥${v.toFixed(4)}`)

    /**
     * Prompt-cache hit rate: cached reads over every input token billed.
     * @param session - wire DTO.
     * @returns ratio in [0,1], or null when the host sent no usage.
     */
    function hitRateOf(session) {
      const u = session?.usage
      if (!u) return null
      const side = (u.uncached ?? 0) + (u.cacheRead ?? 0) + (u.cacheWrite ?? 0)
      return side > 0 ? (u.cacheRead ?? 0) / side : null
    }

    /**
     * DeepSeek 官方峰谷价：北京时间工作日 09:00–12:00、14:00–18:00 为峰时（×2），
     * 其余时间与周末为谷时。日历数据由 lib/holiday-calendar.js 单源生成，
     * 顶栏提醒与历史费用估算（lib/usage-split.js）共用同一份国务院通知。
     */
    // BEGIN GENERATED HOLIDAY CALENDAR (scripts/sync-calendar.mjs) — DO NOT EDIT BY HAND
    const BEIJING_OFFSET_MS = 28800000
    const HOLIDAY_CALENDAR_DATA = {
      "2026": {
        "source": "国务院办公厅关于2026年部分节假日安排的通知",
        "docNo": null,
        "publishedAt": "2025-11-04",
        "url": "https://www.gov.cn/",
        "holidays": [
          "2026-01-01",
          "2026-01-02",
          "2026-01-03",
          "2026-02-15",
          "2026-02-16",
          "2026-02-17",
          "2026-02-18",
          "2026-02-19",
          "2026-02-20",
          "2026-02-21",
          "2026-02-22",
          "2026-02-23",
          "2026-04-04",
          "2026-04-05",
          "2026-04-06",
          "2026-05-01",
          "2026-05-02",
          "2026-05-03",
          "2026-05-04",
          "2026-05-05",
          "2026-06-19",
          "2026-06-20",
          "2026-06-21",
          "2026-09-25",
          "2026-09-26",
          "2026-09-27",
          "2026-10-01",
          "2026-10-02",
          "2026-10-03",
          "2026-10-04",
          "2026-10-05",
          "2026-10-06",
          "2026-10-07"
        ],
        "makeUpWorkdays": [
          "2026-01-04",
          "2026-02-14",
          "2026-02-28",
          "2026-05-09",
          "2026-09-20",
          "2026-10-10"
        ]
      },
      "2027": {
        "source": "国务院办公厅关于2027年部分节假日安排的通知",
        "docNo": "国办发明电〔2026〕10号",
        "publishedAt": "2026-11-05",
        "url": "https://www.gov.cn/gongbao/2026/issue_13106/202611/content_7086651.html",
        "holidays": [
          "2027-01-01",
          "2027-01-02",
          "2027-01-03",
          "2027-02-05",
          "2027-02-06",
          "2027-02-07",
          "2027-02-08",
          "2027-02-09",
          "2027-02-10",
          "2027-02-11",
          "2027-02-12",
          "2027-02-13",
          "2027-04-03",
          "2027-04-04",
          "2027-04-05",
          "2027-05-01",
          "2027-05-02",
          "2027-05-03",
          "2027-05-04",
          "2027-05-05",
          "2027-06-09",
          "2027-09-15",
          "2027-10-01",
          "2027-10-02",
          "2027-10-03",
          "2027-10-04",
          "2027-10-05",
          "2027-10-06",
          "2027-10-07"
        ],
        "makeUpWorkdays": [
          "2027-01-31",
          "2027-02-14",
          "2027-05-08",
          "2027-09-26",
          "2027-10-09"
        ]
      }
    }
    const CALENDAR_COVERAGE = {"years":[2026,2027],"firstYear":2026,"lastYear":2027}
    const CN_HOLIDAYS = new Set(Object.values(HOLIDAY_CALENDAR_DATA).flatMap(entry => entry.holidays))
    // END GENERATED HOLIDAY CALENDAR
    function beijingClock(now) {
      const at = new Date(now + BEIJING_OFFSET_MS)
      return {
        date: at.toISOString().slice(0, 10),
        year: at.getUTCFullYear(),
        day: at.getUTCDay(),
        minutes: at.getUTCHours() * 60 + at.getUTCMinutes(),
      }
    }
    function calendarCovered(date) {
      return CALENDAR_COVERAGE.years.includes(Number(date.slice(0, 4)))
    }
    function isPeakMinute(date, day, minutes) {
      if (CN_HOLIDAYS.has(date)) return false // 法定节假日全天谷时
      // 周末一律谷时：调休上班不改变周六/周日这个事实，官方按星期几判定。
      if (day === 0 || day === 6) return false
      return (minutes >= 9 * 60 && minutes < 12 * 60) || (minutes >= 14 * 60 && minutes < 18 * 60)
    }
    function peakState(now = Date.now()) {
      const { date, year, day, minutes } = beijingClock(now)
      return { peak: isPeakMinute(date, day, minutes), covered: calendarCovered(date), year }
    }
    function peakNow(now = Date.now()) {
      return peakState(now).peak
    }
    /**
     * 下一次峰谷切换。只认 peak 变化——跨年进入未覆盖年份（covered 变化但
     * peak 不变）不是峰谷切换，不能因此给用户一个「X 后进入峰时」的假倒计时。
     * 返回目标时刻的 covered，UI 在最坏情况下（下一次切换落在未覆盖年份）
     * 也会把倒计时收起来。逐分钟推进，上限 16 天（最长 9 天春节假 + 周末）。
     */
    function peakSwitch(now = Date.now()) {
      const start = peakState(now)
      const base = Math.floor(now / 60000) * 60000
      for (let step = 1; step <= 16 * 24 * 60; step += 1) {
        const at = base + step * 60000
        const state = peakState(at)
        if (state.peak !== start.peak) {
          return { at, toPeak: state.peak, covered: state.covered }
        }
      }
      return null
    }
    function leftover(ms) {
      const total = Math.max(0, Math.ceil(ms / 60000))
      return { h: Math.floor(total / 60), m: total % 60 }
    }
    function beijingLabel(now) {
      const at = new Date(now + 8 * 3600e3)
      const two = n => String(n).padStart(2, '0')
      return `${two(at.getUTCHours())}:${two(at.getUTCMinutes())}`
    }

    /**
     * 顶栏的峰谷提醒：一个不可点的状态标签，hover 说明当前时价和下次切换。
     * 谷时绿、峰时橙；颜色不承担语义之外的信息，文字本身也写清楚了。
     */
    function TariffBadge({ now }) {
      const state = peakState(now)
      // now 每 30 秒才变一次；父组件其它状态重渲染时不必重算切换点。
      // 当前或下一次切换落在未覆盖日历年时不给倒计时：次年节假日安排未公布，
      // 按普通工作日推出的切换时刻可能不准。
      const next = React.useMemo(() => {
        if (!state.covered) return null
        const candidate = peakSwitch(now)
        return candidate && candidate.covered ? candidate : null
      }, [now, state.covered])
      const left = next ? leftover(next.at - now) : null
      const span = left ? T.tariffIn(left.h, left.m) : ''
      const when = `${T.tariffBeijing} ${beijingLabel(now)}`
      const base = state.peak
        ? `${T.tariffPeakNow} · ${when}${left ? `\n${T.tariffNextOff.replace('{t}', span)}` : ''}`
        : `${T.tariffOffNow} · ${when}${left ? `\n${T.tariffNextPeak.replace('{t}', span)}` : ''}`
      const years = CALENDAR_COVERAGE.firstYear === CALENDAR_COVERAGE.lastYear
        ? String(CALENDAR_COVERAGE.firstYear)
        : `${CALENDAR_COVERAGE.firstYear}–${CALENDAR_COVERAGE.lastYear}`
      // 未覆盖年份不能静默按普通工作日给出看似确定的峰谷结论。
      const tip = state.covered
        ? base
        : `${T.tariffCalendarIncomplete
          .replace('{years}', years)
          .replace('{year}', String(state.year))}\n${base}`
      return h('span', {
        // tip-r：标签在顶栏偏右，tooltip 向右展开会顶出面板；右对齐更稳。
        className: `aw-tariff tip-r ${state.peak ? 'is-peak' : 'is-off'}${state.covered ? '' : ' is-unknown'}`,
        'data-tip': tip,
        role: 'status',
      }, `${state.peak ? T.tariffPeak : T.tariffOff}${state.covered ? '' : '?'}`)
    }

    /**
     * Bottom-left module: what the context is made of, and what it has cost.
     *
     * The part breakdown comes from `contextTimeline.current`; the usage and
     * cost numbers come from the provider's own token accounting
     * (`tokenUsage` / `contextActivity.cost`), priced at models.dev list rates.
     * Nothing here is inferred from message counts.
     */
    function Composition({ sessions, scopeLabel }) {
      const totals = {}
      let sum = 0
      for (const s of sessions) {
        if (!s.parts) continue
        for (const [k] of PARTS) {
          const v = s.parts[k] ?? 0
          totals[k] = (totals[k] ?? 0) + v
          sum += v
        }
      }
      const caps = new Map()
      for (const s of sessions) {
        if (!s.contextWindow) continue
        const key = modelLabel(modelKey(s.model))
        const prev = caps.get(key) ?? { count: 0, cap: s.contextWindow }
        caps.set(key, { count: prev.count + 1, cap: s.contextWindow })
      }
      const unknown = sessions.filter(s => s.ratio == null).length
      // 构成来自自算折叠（无投影）的会话数；以及只有消息总量、没有逐类明细的会话数
      const composed = sessions.filter(s => s.parts && s.partsSource === 'composed').length
      const breakdownOnly = sessions.filter(s => s.parts && s.partsSource === 'breakdown').length

      // 悬停高亮 + 点击固定：条与图例共用同一个高亮类别（借鉴 dsh-context 的
      // 交互：悬停即时读数，点击钉住便于来回比对）。费用/用量已全部迁到
      // 「会话详情」——构成区只讲构成，避免两块渲染同一份数据。
      const [pinned, setPinned] = React.useState(null)
      const [hover, setHover] = React.useState(null)
      const active = pinned ?? hover
      const dim = k => (active && active !== k ? 0.3 : 1)

      return h('section', { className: 'aw-mod' }, [
        h('div', { className: 'aw-mh', key: 'h' }, [
          h('h3', { key: 't' }, T.composition),
          h('span', {
            key: 's',
            title: '当前上下文快照：把所有选中会话此刻占用的 prompt 加起来。'
              + '它不是累计消耗——累计用量与费用在右侧「会话详情」里。'
              + '容量按模型分别统计，不混算成单一百分比',
          }, sum ? fmt(sum) + ' tok · 当前' : '—'),
        ]),
        // Which sessions this panel is talking about. Without it, a project
        // click and a session click look identical: both just show numbers.
        scopeLabel ? h('div', {
          key: 'scope',
          className: 'aw-scope',
          title: '面板统计范围：跟着驾驶舱里选中的节点走',
        }, scopeLabel) : null,
        h('div', { className: 'aw-mb', key: 'b' }, [
          h('div', {
            className: 'aw-stack',
            key: 'st',
            title: composed
              ? '构成按会话日志逐条折算估算（4 字符≈1 token），各占比仅供定位参考，不作对账依据'
              : '构成比例由事件逐条估算；总量按服务端返回的 prompt 校准，所以各项之和等于顶部那个数',
          },
            PARTS.map(([k, , color]) => (totals[k]
              ? h('i', {
                key: k,
                style: { width: `${(totals[k] / sum) * 100}%`, background: color, opacity: dim(k) },
                title: `${k} ${fmt(totals[k])}`,
              })
              : null)).filter(Boolean)),
          h('div', { className: 'aw-comp', key: 'cp' },
            PARTS.map(([k, label, color]) => h('div', {
              key: k,
              className: 'aw-comp-row',
              'data-on': active === k ? '1' : undefined,
              title: `${label} ${fmt(totals[k] ?? 0)} tok`
                + (sum ? ` · ${((totals[k] ?? 0) / sum * 100).toFixed(1)}%` : '')
                + '\n悬停高亮，点击可钉住这一项',
              onMouseEnter: () => setHover(k),
              onMouseLeave: () => setHover(null),
              onClick: () => setPinned(p => (p === k ? null : k)),
            }, [
              h('span', { key: 's', className: 'sw', style: { background: color, opacity: dim(k) } }),
              h('span', { key: 'k', className: 'k' }, label),
              h('span', { key: 'n', className: 'n' }, sum ? fmt(totals[k] ?? 0) : ''),
              h('span', { key: 'v', className: 'v' },
                sum ? ((totals[k] ?? 0) / sum * 100).toFixed(1) + '%' : '—'),
            ]))),
          // 全 "—" 时给一句人话。否则用户只看到七个破折号，分不清是
          // "这个会话没数据" 还是面板坏了。
          sum === 0 ? h('div', {
            key: 'noParts', className: 'aw-scope',
            title: '服务端 contextTimeline.current / contextBreakdown 都缺失，且会话日志未折叠出构成',
          }, '当前范围暂无上下文构成数据') : null,
          // 费用与命中率一行：作用域（项目/全部/单会话）都保留——左侧是「看板」，
          // 用户习惯在这里一眼看到花销；右侧详情仍然有逐格数字（那是节点事实）。
          (() => {
            let costSum = 0
            let costN = 0
            let inputSide = 0
            let cacheRead = 0
            let requests = 0
            const uncovered = new Set()
            for (const s of sessions) {
              if (Number.isFinite(s.costCny)) { costSum += s.costCny; costN += 1 }
              if (s.costCalendarIncomplete) {
                for (const y of (s.costUncoveredYears ?? [])) uncovered.add(y)
              }
              if (s.usage) {
                inputSide += (s.usage.uncached ?? 0) + (s.usage.cacheRead ?? 0) + (s.usage.cacheWrite ?? 0)
                cacheRead += s.usage.cacheRead ?? 0
              }
              requests += activitySum(s, 'requests')
            }
            if (!costN && !inputSide) return null
            const hit = inputSide > 0 ? cacheRead / inputSide : null
            const multi = sessions.length > 1
            const incompleteYears = [...uncovered].sort((a, b) => a - b)
            return h('div', {
              key: 'agg',
              className: 'aw-agg',
              title: `${multi ? `当前范围（${sessions.length} 个会话）合计` : '本会话累计'}；`
                + '费用按官方人民币价目表，峰谷按日志分桶。逐格明细在右侧「会话详情」'
                + (incompleteYears.length
                  ? `\n节假日日历未覆盖 ${incompleteYears.join('、')} 年，该年法定节假日未计入，费用估算不完整、仅供参考`
                  : ''),
            }, [
              h('span', { key: 'c' }, [
                h('em', { key: 'k' }, multi ? '范围合计' : '预估费用'),
                h('b', { key: 'v' }, (costN ? cny(costSum) : '—') + (incompleteYears.length ? ' ?' : '')),
              ]),
              h('span', { key: 'h' }, [
                h('em', { key: 'k' }, '缓存命中'),
                h('b', { key: 'v' }, hit == null ? '—' : (hit * 100).toFixed(1) + '%'),
              ]),
              h('span', { key: 'r' }, [
                h('em', { key: 'k' }, '请求'),
                h('b', { key: 'v' }, requests ? fmt(requests) : '—'),
              ]),
            ])
          })(),
        ].filter(Boolean)),
        h('div', { className: 'aw-cap', key: 'c' }, [
          h('div', { key: 'b' },
            [...caps.entries()].map(([m, v]) => `${m} × ${v.count}`).join(' · ')),
          unknown ? h('div', { key: 'c' },
            `${unknown} 个会话缺少上下文数据，显示为未知而非 0`) : null,
          composed ? h('div', {
            key: 'e',
            className: 'aw-est',
            title: composed === sessions.length
              ? '构成按会话日志折算估算，仅供定位参考，不作计价依据'
              : `${composed} 个会话的构成为日志折算估算，仅供定位参考`,
          }, `估算：${composed} 个会话构成为日志折算 · 仅供定位`) : null,
          breakdownOnly ? h('div', {
            key: 'bd',
            className: 'aw-est',
            title: '服务端只给了消息总量，没有逐类明细；总量已整体计入「用户输入」，不代表助手回复为 0',
          }, `注意：${breakdownOnly} 个会话的消息量未细分`) : null,
        ].filter(Boolean)),
      ])
    }

    function Matrix({ sessions, selected, onSelect, th }) {
      return h('section', { className: 'aw-mod' }, [
        h('div', { className: 'aw-mh', key: 'h' }, [
          h('h3', { key: 't' }, T.matrix),
          h('span', { key: 's' }, `${sessions.length}`),
        ]),
        h('div', { className: 'aw-mb', key: 'b' }, [
          // Every column names its own unit: a bare "%" next to "占用" reads as
          // decoration, and nobody can tell which of the two columns is which.
          h('div', {
            className: 'aw-mxh',
            key: 'h',
            title: '上下文占用 = 已用 / 容量（与服务端状态栏同口径）；'
              + '条形上的竖线刻度是该会话的压缩点，越过它 DSH 就会压缩历史',
          }, [
            h('span', { key: 'a' }, '会话'),
            h('span', { key: 'b' }, '模型'),
            h('span', { key: 'c' }, '占用 · 压缩点'),
          ]),
          h('div', { className: 'aw-mx', key: 'l', role: 'listbox', 'aria-label': T.matrix },
            sessions.map(s => {
              const point = compactPoint(s)
              return h('div', {
                key: s.id,
                className: 'aw-row',
                role: 'option',
                tabIndex: 0,
                'aria-selected': selected === s.id,
                title: contextHint(s, th),
                onKeyDown: ev => {
                  if (ev.key !== 'Enter' && ev.key !== ' ') return
                  ev.preventDefault()
                  onSelect(selected === s.id ? null : s.id)
                },
                onClick: () => onSelect(selected === s.id ? null : s.id),
              }, [
                h('span', { key: 'n', className: 'nm' }, [
                  h(Icon, { key: 'i', name: s.origin === 'subagent' ? 'sub' : 'chat', size: 12 }),
                  h('span', {
                    key: 't',
                    style: { overflow: 'hidden', textOverflow: 'ellipsis' },
                  }, s.title || T.noTitle),
                ]),
                h('span', { key: 'm', className: 'mdl' }, modelLabel(s.model)),
                // 占用与压缩点同列：条上刻度是压缩点，右侧是占用率。
                // 原来「上下文占用 / 占用率」两列与详情里的数字重复，且没有增加信息。
                h('span', { key: 'o', className: 'occ' }, [
                  h('span', { key: 'b', className: 'bar' }, [
                    h('i', {
                      key: 'f',
                      style: {
                        width: `${Math.min(100, (s.ratio ?? 0) * 100)}%`,
                        background: levelOf(s),
                      },
                    }),
                    point ? h('b', {
                      key: 'k',
                      style: { left: `${Math.min(100, point.ratio * 100)}%` },
                      title: `压缩点 ${pct(point.ratio)}`,
                    }) : null,
                  ]),
                  h('em', { key: 'p', className: 'pcnum', title: s.compactions ? `已压缩 ${s.compactions} 次` : null }, pct(s.ratio)),
                ]),
              ])
            })),
        ]),
      ])
    }

    function Inspector({ session, onOpen, th }) {
      if (!session) {
        return h('section', { className: 'aw-mod' }, [
          h('div', { className: 'aw-mh', key: 'h' }, [h('h3', { key: 't' }, T.inspector)]),
          h('div', { className: 'aw-insp', key: 'e' }, h('div', { className: 'aw-insp-empty' }, [
            h(Icon, { key: 'i', name: 'network', size: 20 }),
            h('span', { key: 's' }, T.pickNode),
          ])),
        ])
      }
      const rawDays = Object.keys(session.activityDays ?? {}).sort()
      const activeDays = rawDays.length
      // 「近 N 天活跃」曾经按“有数据的天数”写，但日期可能跨一个月——用户看到
      // 「近 3 天」配着 11-14→12-13 会直接误解。这里改成：x 轴用**真实连续日期**
      // 补齐（≤62 天），标签写清「活跃 N 天 · 起→止」，跨月也一眼看得出。
      let days = rawDays
      let vals = rawDays.map(d => session.activityDays[d]?.tokens ?? 0)
      if (rawDays.length >= 2) {
        const startMs = Date.parse(rawDays[0] + 'T00:00:00Z')
        const endMs = Date.parse(rawDays[rawDays.length - 1] + 'T00:00:00Z')
        const span = Math.round((endMs - startMs) / 86400000) + 1
        if (Number.isFinite(span) && span > 0 && span <= 62 && span !== rawDays.length) {
          days = []
          vals = []
          for (let i = 0; i < span; i += 1) {
            const d = new Date(startMs + i * 86400000).toISOString().slice(0, 10)
            days.push(d)
            vals.push(session.activityDays[d]?.tokens ?? 0)
          }
        }
      }
      const mx = Math.max(1, ...vals)
      // 活跃度曲线：面积 + 折线 + 末点。柱状在窄卡片里像一排柱子、基线不齐，
      // 折线更像「趋势」（参考 dsh-context 时间线的观感），且天然自适应宽度。
      let spark
      if (vals.length >= 3) {
        const W = 100
        const H = 30
        const max = Math.max(...vals) || 1
        const pts = vals.map((v, i) => [
          vals.length === 1 ? W / 2 : (i / (vals.length - 1)) * W,
          H - 2 - (v / max) * (H - 6),
        ])
        const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' ')
        const area = `${line} L${W} ${H} L0 ${H} Z`
        const stroke = levelOf(session)
        spark = h('svg', {
          className: 'aw-spark-svg',
          viewBox: `0 0 ${W} ${H}`,
          preserveAspectRatio: 'none',
          'aria-hidden': 'true',
        }, [
          h('path', { key: 'a', d: area, fill: stroke, opacity: 0.16 }),
          h('path', {
            key: 'l', d: line, fill: 'none', stroke, strokeWidth: 1.4,
            'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke',
          }),
          h('circle', {
            key: 'd', cx: pts[pts.length - 1][0], cy: pts[pts.length - 1][1], r: 1.8, fill: stroke,
            'vector-effect': 'non-scaling-stroke',
          }),
        ])
      } else if (vals.length > 0) {
        spark = h('div', { className: 'aw-muted', key: 'one' },
          `${fmt(vals[vals.length - 1])} tok · ${days[days.length - 1]} · 仅 ${vals.length} 天数据`)
      } else {
        spark = h('div', { className: 'aw-muted', key: 'none' }, T.noDaily)
      }

      return h('section', { className: 'aw-mod' }, [
        h('div', { className: 'aw-mh', key: 'h' }, [
          h('h3', { key: 't' }, T.inspector),
          h('span', { key: 's', style: { color: levelOf(session) } }, levelText(session)),
        ]),
        h('div', { className: 'aw-insp', key: 'b' }, [
          h('div', { key: 't', className: 'aw-it' }, session.title || T.noTitle),
          // KV 缓存过期：头部徽标只留一个点，真正的说明放在详情里（空间够、
          // 用户点开详情就是要看这个会话的“健康状态”）。
          session.cacheCold ? h('div', {
            key: 'kv',
            className: 'aw-kvcold-insp',
            title: cacheColdHint(session),
          }, `距上次对话 ${Math.round(Number(session.cacheGapDays) || 0)} 天 · KV 缓存或许已过期，续聊可能按未命中计费`) : null,
          h('div', { key: 'm', className: 'aw-im' }, [
            h('span', { key: 'p' }, session.project),
            h('span', { key: 'd' }, '·'),
            h('span', { key: 'o' }, session.origin === 'subagent' ? T.sub : T.main),
            h('span', { key: 'd2' }, '·'),
            h('span', { key: 'mo', title: session.model ?? '' }, modelLabel(session.model)),
            h('span', { key: 'd3' }, '·'),
            h('span', { key: 't2' }, relTime(session.updatedAt)),
            vals.length ? h('span', { key: 't3' },
              `· 近 ${vals.length} 天 ${fmt(vals.reduce((a, b) => a + b, 0))} tok`) : null,
          ].filter(Boolean)),
          h('div', { key: 'g', className: 'aw-ig' }, [
            h('div', { key: 'a', className: 'aw-kv' }, [
              h('div', { key: 'k', className: 'k' }, T.used),
              h('div', { key: 'v', className: 'v' }, fmt(session.total)),
            ]),
            h('div', { key: 'b', className: 'aw-kv' }, [
              h('div', { key: 'k', className: 'k' }, T.capacity),
              h('div', { key: 'v', className: 'v' }, fmt(session.contextWindow)),
            ]),
            h('div', { key: 'c', className: 'aw-kv', title: contextHint(session, th) }, [
              h('div', { key: 'k', className: 'k' }, T.usage),
              h('div', { key: 'v', className: 'v', style: { color: levelOf(session) } },
                pct(session.ratio)),
            ]),
            h('div', { key: 'd', className: 'aw-kv' }, [
              h('div', { key: 'k', className: 'k' }, T.turnsSteps),
              h('div', { key: 'v', className: 'v' },
                `${session.turns ?? '—'} / ${session.steps ?? '—'}`),
            ]),
            h('div', {
              key: 'e',
              className: 'aw-kv',
              title: (session.costSource === 'totals'
                  ? '按谷时价估算：没读到请求时间，仅供比较，不是账单金额'
                  : session.costSource === 'log'
                    ? '按 DeepSeek 官方价目表计价，峰谷按会话日志里的请求时间分桶'
                    : '按 DeepSeek 官方价目表计价，峰时按 2× 计')
                  + (session.costCalendarIncomplete
                    ? `\n节假日日历未覆盖 ${(session.costUncoveredYears ?? []).join('、')} 年，该年法定节假日未计入，费用估算不完整、仅供参考`
                    : ''),
              }, [
                h('div', { key: 'k', className: 'k' }, T.cost),
                h('div', { key: 'v', className: 'v' },
                  `${session.costSource === 'totals' && session.costCny != null ? '≈' : ''}${cny(session.costCny)}`
                  + (session.costCalendarIncomplete ? ' ?' : '')),
              ]),
            h('div', {
              key: 'f',
              className: 'aw-kv',
              title: session.usage
                ? `命中缓存的输入 token / 全部输入 token`
                  + `\n${fmt(session.usage.cacheRead)} / `
                  + `${fmt((session.usage.uncached ?? 0) + (session.usage.cacheRead ?? 0) + (session.usage.cacheWrite ?? 0))} tok`
                : '该会话还没有取到 token 用量',
            }, [
              h('div', { key: 'k', className: 'k' }, T.cacheHit),
              h('div', { key: 'v', className: 'v' }, pct(hitRateOf(session))),
            ]),
            // 累计用量与费用从「上下文构成」迁来：构成区只讲构成，事实与花销都在这里。
            h('div', {
              key: 'g2',
              className: 'aw-kv',
              title: `未命中缓存 + 命中缓存 + 缓存写入之和（本会话累计输入）`
                + (session.usage ? `\n${fmt((session.usage.uncached ?? 0) + (session.usage.cacheRead ?? 0) + (session.usage.cacheWrite ?? 0))} tok` : ''),
            }, [
              h('div', { key: 'k', className: 'k' }, T.tokIn),
              h('div', { key: 'v', className: 'v' },
                session.usage
                  ? fmt((session.usage.uncached ?? 0) + (session.usage.cacheRead ?? 0) + (session.usage.cacheWrite ?? 0))
                  : '—'),
            ]),
            h('div', {
              key: 'h2',
              className: 'aw-kv',
              title: '按会话按日累计的模型请求次数（来自 host 的活动统计）',
            }, [
              h('div', { key: 'k', className: 'k' }, T.requests),
              h('div', { key: 'v', className: 'v' },
                (() => {
                  const n = activitySum(session, 'requests')
                  return n ? fmt(n) : '—'
                })()),
            ]),
          ]),
          // 活跃度小图 + 压缩事实：spark 原先只算不画（死代码），这里接上——
          // 详情区需要一眼能看出「这个会话最近在烧多少、被压缩过几次」。
          // 没有按日统计时不画空图（复制/接管过来的会话可能没有活动记录）。
          vals.length ? h('div', {
            key: 'ch', className: 'aw-sec',
            title: '按日累计的计费 token（host 活动统计）。横轴是真实日期，没活动的日子计 0',
          }, `活跃 ${activeDays} 天${activeDays > 1 ? ` · ${rawDays[0]} → ${rawDays[rawDays.length - 1]}` : ` · ${rawDays[0]}`}`) : null,
          vals.length ? h('div', { key: 'chb', className: 'aw-spark' }, spark) : null,
          vals.length ? h('div', { key: 'chc', className: 'aw-spark-cap' }, [
            h('span', { key: 'a' }, days[0]),
            h('span', { key: 'b' },
              `合计 ${fmt(rawDays.reduce((a, d) => a + (session.activityDays[d]?.tokens ?? 0), 0))} tok`),
            h('span', { key: 'c' }, days[days.length - 1]),
          ]) : null,
          h('div', {
            key: 'cm', className: 'aw-muted',
            title: '压缩次数只数「历史被摘要替换」的全量压缩（每次成功压缩一条 summary）；'
              + '工具结果裁剪（prune）是丢弃单条工具输出的记录数，不是压缩次数',
          }, session.compactions == null
            // null = 日志统计还没读到（每轮预算 6 个会话，稍后自动补齐），
            // 不能显示成 0——那是「确认从未压缩过」的错误断言。
            ? '压缩统计尚未读取（稍后自动刷新）'
            : `已压缩 ${session.compactions} 次`
              + (session.prunes ? ` · 裁剪工具结果 ${session.prunes} 条` : '')
              + (session.lastCompactionAt ? ` · 最近一次 ${relTime(session.lastCompactionAt)}` : '')),
          // 构成明细已移到「上下文构成」（同一份数据只渲染一次）；
          // 这里补一句可跳转的说明，避免用户以为详情缺了信息。
          h('div', { key: 's2', className: 'aw-sec' }, T.parts),
          h('div', { key: 'np', className: 'aw-muted' },
            '构成条与七类明细见左侧「上下文构成」——同一份数据不重复渲染'),
        ]),
        h('div', { className: 'aw-iact', key: 'act' },
          h('button', {
            className: 'aw-btn primary',
            onClick: () => onOpen(session.id),
          }, [h(Icon, { key: 'i', name: 'enter', size: 14 }), T.openNative])),
      ])
    }

    /* ══════════════════ workspace: native panes ══════════════════ */

        /** Zoom levels offered in each pane header. */
    const ZOOM_STEPS = [1, 0.85, 0.7, 0.55]
    /** Slider order: small on the left, 100% on the right. */
    const ZOOM_LADDER = [0.55, 0.7, 0.85, 1]

    /**
     * One pane = one **native** conversation.
     *
     * The shipped `conversation.content` factory is hosted here, wrapped in the
     * `SessionProvider` the renderer hands our registration. That is the whole
     * reason the panel declares a session-scoped child slot: it is what makes
     * `standardKit()` inject `SessionProvider` + `renderFactorySlot`.
     *
     * Not an iframe: the desktop shell runs preload only in the main frame, so a
     * framed copy of the app never boots. Not a re-implementation either — this
     * is the same component the shipped Conversation panel renders, so tool
     * rows, approvals and Chat/Trajectory tabs come for free.
     *
     * Zoom renders the conversation at `1/zoom` of the pane and scales it back
     * down, so 70% shows ~1.4x more content at 70% size.
     */
    function NativePane({ session, kit, index, total, onClose, onOpenNative, th, flash, heroCreate, onLiveTurn, onPickWorkspace }) {
      const ctx = React.useRef(window.__SESSION_MATRIX_CTX__).current
      const [reference, setReference] = React.useState(null)
      const [ready, setReady] = React.useState(false)
      const [retainError, setRetainError] = React.useState(null)
      // 新版宿主的会话组件契约变化时，原生嵌入会渲染成空壳（「会话不可用」）。
      // 检测到就切到只读摘要，而不是把坏掉的界面摆给用户看。
      const [embedFailed, setEmbedFailed] = React.useState(false)
      const nativeRef = React.useRef(null)
      // 头部窄栏自适应：容器查询在 Electron 版本上偶发不生效（实测真机仍重叠），
      // 改用 ResizeObserver 直接量头部宽度，窄了就先收缩放器、再收「占用」标签。
      const headRef = React.useRef(null)
      const [narrow, setNarrow] = React.useState(false)
      // 翻转后的 composer 残留清理任务：hero→active 翻转会重挂载工厂输出，
      // 部分宿主（桌面端实测）此刻 composer 会从会话草稿态恢复出刚发送的
      // 文本。任务由发送确认路径投递，独立 effect 消费；跨 effect 生存所以
      // 必须放 ref 而不是局部变量（hero 活动信号 effect 在翻转时即被清理）。
      const draftClearRef = React.useRef(null)
      // Zoom is per session, not global: a value set in one pane must not make
      // every newly opened pane start zoomed out.
      const [zoom, setZoom] = React.useState(() => {
        try {
          const v = Number(localStorage.getItem(`aw.zoom.${session.id}`))
          return ZOOM_STEPS.includes(v) ? v : 1
        } catch { return 1 }
      })
      const id = session.id

      // 头部宽度 → 收起低优先级控件（缩放器 / KV 文案），避免窄分栏文字重叠。
      React.useEffect(() => {
        const el = headRef.current
        if (!el || typeof ResizeObserver !== 'function') return undefined
        const ro = new ResizeObserver(entries => {
          const w = entries[0]?.contentRect?.width ?? el.clientWidth
          setNarrow(w < 620)
        })
        ro.observe(el)
        return () => ro.disconnect()
      }, [])

      // Retain for exactly as long as this pane shows the session. The signal is
      // the backstop for unmounts that skip cleanup (fast refresh, error
      // boundary); release() runs in the cleanup path either way.
      React.useEffect(() => {
        if (!id || typeof ctx?.sessions?.retain !== 'function') return undefined
        const controller = new AbortController()
        let ref = null
        try {
          ref = ctx.sessions.retain(id, {
            // hero 相位（面板内嵌的原生新建页）借用宿主的 'mainView' 源：
            // 新建页里的模式/Agent 预设选择器（AgentPresetSeat）只对主视图
            // 持有的会话渲染（retainedBy.mainView > 0），插件面板激活时主视图
            // 必然没在显示会话，此刻唯一计入 mainView 的就是我们的空白会话，
            // 不会与宿主产生歧义；其余读者（窗口标题/提醒/open-in-app）在此
            // 状态下读到的都是空白会话，无副作用。非 hero 会话用插件自己的源。
            source: heroCreate ? 'mainView' : 'dsh-session-matrix',
            // 宿主所有渲染对话的地方都带这个 facet；缺了它句柄只是“占位”，
            // 会话骨架会画出来但消息流不会被装载（表现为一直「加载更早」）。
            facets: { conversation: true },
            signal: controller.signal,
          })
          setRetainError(null)
          // The reference is a handle, not an opened session: rendering the
          // factory before `ready` settles makes the conversation paint its
          // "会话不可用" state, which then sticks.
          Promise.resolve(ref.ready).then(() => {
            if (!controller.signal.aborted) {
              setReference(ref)
              setReady(true)
            }
          }, error => {
            if (!controller.signal.aborted) setRetainError(error)
          })
        } catch (error) {
          setRetainError(error)
        }
        return () => {
          controller.abort()
          try { ref?.release?.() } catch { /* already released */ }
          setReference(null)
          setReady(false)
        }
      }, [id, ctx, heroCreate])

      // hero 相位的活动信号：用户在嵌入的新建页里发出首条消息后，wire 的
      // turns/blank 有滞后窗口（桌面上可达数十秒），期间工厂会把对话内容画在
      // hero 布局里——新建页和对话上下交叠。三条检测路径，按确认速度排序：
      // ①发送意图确认（主路径）：按 Enter 或点发送按钮时记下 composer 文本，
      //   80ms 轮询里发现 composer 被清空（文本被消费 = 消息已发出）立即翻转。
      //   composer 清空发生在发送瞬间，不依赖思考期间对话区的任何渲染——
      //   0.21.1 的内容检测在真机上要等模型结果返回才有消息行/用量文本，
      //   新建页因此挂满整个思考期，此路径消除该窗口。
      // ②常驻轮询兜底：对话特征信号（消息行元素 / 「用量 X tok」/「已完成，
      //   用时」/回显文本——只出现在对话内容里，新建页没有）命中即翻转，
      //   覆盖没被捕获的发送方式（语音、粘贴发送等）。
      // 选择器不能用 [class*="_row"] 宽匹配：新建页自己的布局元素就带 row
      // 类名，会让空白页误翻转（真机 e2e 实测）。
      React.useEffect(() => {
        if (!heroCreate || !ready) return undefined
        const box = nativeRef.current
        if (!box) return undefined
        let sentText = ''
        let armedUntil = 0
        let stopped = false
        let timer = null
        const readComposer = () => {
          const t = box.querySelector('textarea, [contenteditable="true"]')
          return t ? String(t.value ?? t.textContent ?? '') : null
        }
        const tick = () => {
          if (stopped) return
          // ①发送意图确认窗口：armedUntil 之内 composer 被清空或卸载
          //   （文本被消费 = 已发出）即翻转。只认「清空」，不认「文本变了」：
          //   pointerdown 会误 arm（点模式选择器等按钮），但发送的唯一即时
          //   痕迹是 composer 清空，用户继续打字不该翻转。
          if (sentText && Date.now() < armedUntil) {
            const cur = readComposer()
            if (cur === null || !cur.trim()) {
              // 投递残留清理任务：翻转重挂载后部分宿主会把已发送文本恢复回
              // composer（桌面端实测），独立 effect 在 3 秒窗口内兜住。
              draftClearRef.current = { text: sentText, until: Date.now() + 3000 }
              trace('live-turn', { id, reason: 'send-confirmed' })
              onLiveTurn?.(id)
              return
            }
          }
          // ②常驻轮询兜底：对话特征信号（同 0.21.1，保留自愈能力）。
          const b = nativeRef.current
          if (b) {
            const rows = b.querySelectorAll('[data-message-id], article').length
            const text = (b.innerText || '').replace(/\s+/g, '')
            const want = sentText.length >= 4 ? sentText.replace(/\s+/g, '') : ''
            const echo = want && text.includes(want)
            if (rows > 0 || echo || /\d+(\.\d+)?K?tok/i.test(text) || text.includes('已完成，用时')) {
              trace('live-turn', { id, rows, echo: Boolean(echo), reason: 'content' })
              onLiveTurn?.(id)
              return
            }
          }
          timer = setTimeout(tick, sentText && Date.now() < armedUntil ? 80 : 250)
        }
        const armSend = target => {
          const t = target?.closest?.('textarea, [contenteditable="true"]')
            ?? box.querySelector('textarea, [contenteditable="true"]')
          const v = t ? String(t.value ?? t.textContent ?? '').trim() : ''
          if (!v) return
          sentText = v
          armedUntil = Date.now() + 2500
          trace('live-send', { id })
        }
        const onKey = e => {
          if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return
          const t = e.target?.closest?.('textarea, [contenteditable="true"]')
          const v = t ? String(t.value ?? t.textContent ?? '').trim() : ''
          if (!v) return
          armSend(t)
        }
        const onDown = e => {
          if (!e.target?.closest?.('button')) return
          armSend(null)
        }
        box.addEventListener('keydown', onKey, true)
        box.addEventListener('pointerdown', onDown, true)
        timer = setTimeout(tick, 250)
        return () => {
          stopped = true
          clearTimeout(timer)
          box.removeEventListener('keydown', onKey, true)
          box.removeEventListener('pointerdown', onDown, true)
        }
      }, [heroCreate, ready, id, onLiveTurn])

      // 翻转后的 composer 残留清理（消费 draftClearRef）：3 秒窗口内，若
      // composer 内容与刚发送的文本**完全一致**，用 React 兼容方式清空——
      // textarea/input 走 native setter + input 事件（宿主 onChange/草稿态
      // 一并清掉），contenteditable 走 execCommand。只认完全相等：用户此刻
      // 已开始输入新消息（内容不同）绝不能被清掉。窗口过期未命中即丢弃。
      React.useEffect(() => {
        if (!ready) return undefined
        let stopped = false
        let timer = null
        const tick = () => {
          if (stopped) return
          const task = draftClearRef.current
          if (!task) return
          if (Date.now() > task.until) { draftClearRef.current = null; return }
          const b = nativeRef.current
          const t = b?.querySelector('textarea, [contenteditable="true"]')
          if (t) {
            const v = String(t.value ?? t.textContent ?? '').trim()
            if (v && v === task.text) {
              trace('composer-residue-clear', { id, len: v.length })
              if (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT') {
                const proto = t.tagName === 'TEXTAREA'
                  ? window.HTMLTextAreaElement.prototype
                  : window.HTMLInputElement.prototype
                Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(t, '')
                t.dispatchEvent(new Event('input', { bubbles: true }))
              } else {
                t.focus()
                document.execCommand('selectAll', false, null)
                document.execCommand('delete', false, null)
              }
            }
          }
          timer = setTimeout(tick, 120)
        }
        timer = setTimeout(tick, 120)
        return () => { stopped = true; clearTimeout(timer) }
      }, [ready, id])

      React.useEffect(() => {
        // hero 相位（新建的空白会话）本来就没有消息行——composer 和新建页
        // 就是它的正确状态，探测必须让位；首条消息后 heroCreate 翻转再恢复。
        if (!ready || embedFailed || heroCreate) return undefined
        // 长会话装载可能超过一次探测窗口：只有连续三次（约 7.5s）都拿不到消息行
        // 才判定失败；一旦看到消息行就停止探测。
        let tries = 0
        const timer = setInterval(() => {
          tries += 1
          const box = nativeRef.current
          if (!box) return
          const text = (box.innerText || '').replace(/\s+/g, '')
          // 新版宿主可能给几种失败态：占位不可用、聊天记录加载失败、整块空白，
          // 或者「加载更早」但一条消息行都没有（客户端实测就是这种）。
          const FAIL = ['会话不可用', '无法加载聊天记录', '加载聊天记录失败']
          // 关键判据是“一条消息行都没有”：真正有历史时即便顶部有「加载更早」
          // 也一定伴随消息行；短会话（1 条消息）不能因此被误判成失败。
          const rows = box.querySelectorAll('[class*="_row"], [data-message-id], article').length
          const empty = !/\S/.test(FAIL.reduce((acc, k) => acc.split(k).join(''), text))
          const stuck = text.includes('加载更早') && rows === 0
          const broken = FAIL.some(k => text.includes(k)) || empty || stuck
          if (!broken) { clearInterval(timer); return }
          if (tries >= 3) {
            trace('embed-failed', { id, rows, len: text.length })
            clearInterval(timer); setEmbedFailed(true)
          }
        }, 2500)
        return () => clearTimeout(timer)
      }, [ready, embedFailed, id, heroCreate])

      const applyZoom = next => {
        setZoom(next)
        try { localStorage.setItem(`aw.zoom.${id}`, String(next)) } catch { /* private mode */ }
      }

      const { SessionProvider, renderFactorySlot } = kit ?? {}
      // Verified against the shipped panel: it derives the factory phase from
      // shellPhase, openState and the session-list blank flag.
      //
      //   settling = shellPhase === blank && openState === loading
      //   hero     = blank === true || (shellPhase === blank && openState === open)
      //
      // The pane slot injects neither a session id nor the conversation store,
      // and the one status hook it does inject (useSessionStatus) carries run
      // state only: { running, pendingInteraction, completionUnread }. There is
      // no settling/hero signal to read here. Listed sessions are open and
      // non-blank, so 'active' is right for them — EXCEPT the blank session a
      // "新建会话" button just put in this pane: the factory renders the native
      // new-session page (whale, workspace/mode pickers, composer) for the hero
      // phase, and an 'active' blank paints the unusable state instead, which
      // the embed probe then treated as a failed load and tore down. That was
      // the "new-session view exits itself after a while" bug. Blank ⇒ hero;
      // the first message flips the session non-blank and the phase follows.
      const phase = heroCreate ? 'hero' : 'active'

      const scaled = zoom < 0.999
      const canRender = typeof SessionProvider === 'function' && typeof renderFactorySlot === 'function'

      const risk = session.risk === 'crit' ? 'crit' : session.risk === 'warn' ? 'warn' : null
      const zoomIdx = Math.max(0, ZOOM_LADDER.indexOf(zoom))

      return h('div', {
        className: 'aw-pane',
        'data-pane': id,
        'data-risk': risk ?? 'ok',
        'data-flash': flash ? '1' : undefined,
        'data-phase': phase,
      }, [
        h('div', {
          className: `aw-pane-h${risk ? ` ${risk}` : ''}`,
          key: 'h',
          ref: headRef,
          'data-narrow': narrow ? '1' : undefined,
        }, [
          h('span', { key: 'dot', className: 'aw-dot', style: { background: levelOf(session) } }),
          h('span', { key: 't', className: 't', title: session.title }, session.title || T.noTitle),
          // A subagent session cannot be prompted directly, so its composer
          // reports "会话不可用". Say so up front instead of letting it look
          // like a broken pane.
          session.origin === 'subagent' ? h('span', {
            key: 'ro',
            className: 'aw-ro',
            title: '子代理会话：可以查看，但不能在这里直接发消息',
          }, '只读 · 子代理') : null,
          // Zoom is pinned to the optical centre of the header, on purpose:
          // while it sat next to the context figure it read as "the slider that
          // controls context". It only changes the display size.
          h('span', {
            key: 'zoom',
            className: 'aw-zoom',
            title: `内容缩放 ${Math.round(zoom * 100)}%（只改变显示大小，不影响会话）`,
          }, [
            h('span', { key: 'k', className: 'aw-zoom-k' }, T.zoom),
            h('input', {
              key: 'r',
              type: 'range',
              className: 'aw-zoom-range',
              min: 0,
              max: ZOOM_LADDER.length - 1,
              step: 1,
              value: zoomIdx,
              'aria-label': `内容缩放，当前 ${Math.round(zoom * 100)}%`,
              onChange: ev => applyZoom(ZOOM_LADDER[Number(ev.target.value)] ?? 1),
            }),
            h('span', { key: 'v', className: 'aw-zoom-val' }, `${Math.round(zoom * 100)}%`),
          ]),
          h('span', { key: 'sp', className: 'aw-grow' }),
          // data-tip instead of title: the native tooltip waits ~1s, and this is
          // the number people hover most often.
          h('span', { key: 'm', className: 'ctx tip-r', 'data-tip': contextHint(session, th) }, [
            h('span', { key: 'k', className: 'ctxk' }, '上下文占用'),
            h('span', { key: 'v', className: 'ctxv' }, pct(session.ratio)),
          ]),
          // KV 缓存可能已过期：距上次真人请求超过保留窗口（Agent 约 3 天、Chat 约
          // 7 天）时提示。官方口径是「不再使用后几小时到几天自动清空、无固定 TTL」，
          // 所以措辞用「或许已过期」。窄分栏下只留图标（container query 收起文字），
          // 详细解释都在悬停预览里。
          session.cacheCold ? h('span', {
            key: 'kv',
            className: 'aw-kvcold tip-r',
            'data-tip': cacheColdHint(session),
          }, [
            h('i', { key: 'd', className: 'kvd' }),
            h('span', { key: 't', className: 'kvtext' }, 'KV 缓存'),
          ]) : null,
          risk ? h('span', {
            key: 'rk',
            className: `aw-risk ${risk} tip-r`,
            'data-tip': session.firstApproach
              ? `首次接近临界线（压缩点 × ${Math.round((th?.criticalFactor ?? DEFAULT_FACTORS.criticalFactor) * 100)}%）：还没有压缩过，历史完整可用；建议收尾当前这一步后观察`
              : risk === 'crit'
                ? `已到临界线，建议交接${typeof session.compactions === 'number' && session.compactions > 0
                  ? `（已压缩 ${session.compactions} 次，细节损失叠加）` : ''}`
                : `接近压缩点（压缩点 × ${Math.round((th?.warnFactor ?? DEFAULT_FACTORS.warnFactor) * 100)}%）${typeof session.compactions === 'number' && session.compactions > 0
                  ? `，已压缩 ${session.compactions} 次` : ''}：再增长一段就会触发自动压缩`,
          }, risk === 'crit' ? T.levelCrit : T.levelWarn) : null,
          h('button', {
            key: 'open',
            className: 'aw-btn ghost',
            style: { height: 22, padding: '0 8px' },
            title: T.openNative,
            onClick: () => onOpenNative(id),
          }, [h(Icon, { key: 'i', name: 'enter', size: 13 }), T.enter]),
          total > 1 ? h('button', {
            key: 'x',
            className: 'x',
            title: T.closePane,
            onClick: () => onClose(index),
          }, h(Icon, { name: 'close', size: 13 })) : null,
        ].filter(Boolean)),

        h('div', { key: 'b', className: 'aw-pane-b' }, [
          !canRender
            ? h('div', { key: 'nc', className: 'aw-pane-fallback' }, [
              h('div', { key: 'a' }, '当前 DSH 版本没有向插件面板注入会话渲染入口'),
              h('div', { key: 'b', className: 'sub' },
                'fallback 生效：可以点「进入」在原生界面查看该会话'),
            ])
            : retainError || embedFailed
              ? h('div', { key: 'sum', className: 'aw-pane-sum' }, [
                h('div', { key: 'h', className: 'aw-sum-h' }, '只读摘要'),
                h('div', { key: 'm', className: 'aw-sum-meta' },
                  [
                    session.model ? session.model.replace('deepseek-flash', 'V4.1 Flash').replace('deepseek-pro', 'V4 Pro') : null,
                    session.turns != null ? `${session.turns} 轮 ${session.steps ?? '—'} 步` : null,
                    `上下文 ${pct(Math.min(session.ratio ?? 0, 1))}`,
                    session.compactions ? `已压缩 ${session.compactions} 次` : null,
                  ].filter(Boolean).join(' · ')),
                session.usage ? h('div', { key: 'u', className: 'aw-sum-meta' },
                  `累计 ${fmt((session.usage.uncached ?? 0) + (session.usage.cacheRead ?? 0) + (session.usage.cacheWrite ?? 0) + (session.usage.output ?? 0))} tok`
                  + ` · 缓存命中 ${pct(session.usage.cacheRead && (session.usage.cacheRead + session.usage.uncached) > 0
                    ? session.usage.cacheRead / (session.usage.cacheRead + session.usage.uncached) : null)}`) : null,
                session.lastPrompt ? h('div', { key: 'p', className: 'aw-sum-prompt' },
                  `最近输入：${String(session.lastPrompt).slice(0, 160)}`) : null,
                h('div', { key: 'n', className: 'aw-sum-note' },
                  '当前 DSH 版本的嵌入对话接口有变化，面板先显示只读摘要；点右上角「进入」可在原生界面继续这个会话。'),
                h('button', {
                  key: 'go', className: 'aw-btn', type: 'button',
                  style: { alignSelf: 'flex-start', height: 26 },
                  onClick: () => onOpenNative(id),
                }, '在原生界面打开'),
              ])
              : reference && ready
                ? h('div', {
                  key: 'box',
                  className: 'aw-zoombox',
                  'data-zoom': zoom,
                }, h('div', {
                  className: 'aw-zoom-inner',
                  style: scaled ? {
                    width: `${(100 / zoom).toFixed(2)}%`,
                    height: `${(100 / zoom).toFixed(2)}%`,
                    transform: `scale(${zoom})`,
                    transformOrigin: '0 0',
                  } : { width: '100%', height: '100%' },
                }, h(SessionProvider, { session: reference },
                  h('div', { className: 'aw-native', 'data-native': id, ref: nativeRef },
                    renderFactorySlot('conversation.content', {
                      variant: 'embedded',
                      phase,
                      hero: phase === 'hero',
                      // hero 相位必传：新建页的工作区下拉靠它把「所选工作区的空白
                      // 会话」换进本窗格（宿主契约，见 WorkspaceView.onPickWorkspace）。
                      // 不传时下拉只改 UI 状态，消息仍落进创建时的工作区（实测 bug）。
                      ...(phase === 'hero' && typeof onPickWorkspace === 'function' ? {
                        onWorkspaceSelected: (workspaceId, adopt) =>
                          onPickWorkspace(id, index, workspaceId, adopt),
                      } : {}),
                    })))))
                : h('div', { key: 'w', className: 'aw-pane-fallback' }, '正在接管会话…'),
        ]),
      ])
    }

    const MAX_PANES = 4
    /**
     * First-run layout: the full 2×2 grid with every cell empty.
     *
     * The panel's job on entry is to let you choose; auto-opening a session
     * also made "four empty cells" unreachable, because any all-empty row was
     * immediately snapped back to a filled one.
     */
    const EMPTY_PANES = [null, null]

    function WorkspaceView({
      sessions, allSessions, projects, allProjects, filter, setFilter, panes, setPanes, onOpenNative, railW, onRailW, kit, th, flashId,
      pendingRef, notify, persistPending, liveIds, onLiveTurn,
    }) {
      // Pane pruning must judge against EVERY live session, not the filtered
      // view: pruning on the filtered list would close a pane whenever its
      // session merely fell outside the current search/scope.
      // （knownSessions 冗余定义已随第二条修剪路径一并移除——窗格清理只在
      // 根级修剪 effect 一处发生。）
      const openIds = new Set(panes.filter(Boolean))
      const full = panes.length >= MAX_PANES

      // ── 空态新建会话：面板内嵌原生新建页 ────────────────────────────
      // uiWorkspace.connectWorkspace(wsId) → SessionId：复用工作区的空白成员
      // 或新建一个（实现里没有任何导航动作，已核对 0.3.0 宿主源码），拿到 id
      // 直接装进右侧窗格。窗格按 hero 相位渲染这个空白会话——renderFactorySlot
      // 的 conversation.content 工厂对 hero 相位画的就是原生新建页（鲸鱼 logo、
      // 工作区下拉、对话模式下拉、composer，见截图），和原生「新会话」看到的是
      // 同一个组件的同一个状态，只是嵌在我们面板里。用户发出第一条消息后，会话
      // 不再是 blank，相位自动切回 active，变成正常的对话视图。
      // 该面 0.2.2-rc.1 起就有；仍然运行时探测，老宿主/演示模式下按钮不出现，
      // 空态退回纯引导。
      const createFace = (() => {
        const c = window.__SESSION_MATRIX_CTX__
        const face = c && (typeof c.get === 'function' ? c.get('uiWorkspace') : c.uiWorkspace)
        return face && typeof face.connectWorkspace === 'function' ? face : null
      })()
      // 目标工作区：筛选了具体项目就用它（行上带宿主 workspaceRegistry 的 id），
      // 全量视图用列表第一行（按会话数排序，即最活跃的工作区）。传进来的 projects
      // 已被 stub 过滤：零会话的新用户一行都不剩，而这恰是最需要入口的场景——
      // 所以全量视图再兜底到宿主注册表的原始行（默认工作区）。派生行 id 为 null，
      // 跳过；没有真实工作区时按钮不出现。
      const createTarget = filter.project !== '__all'
        ? projects.find(p => p.title === filter.project && p.id)
        : (projects.find(p => p.id) ?? (allProjects ?? []).find(p => p.id))
      const canCreate = Boolean(createFace && createTarget)
      const [creating, setCreating] = React.useState(false)
      // 槽位归属：点的是哪个分栏的按钮，新会话就进哪个分栏——多分栏时每格
      // 的空态按钮都要对自己的槽位负责，而不是无脑填第一个空槽。
      const createSession = slot => {
        if (!createFace || !createTarget || creating) {
          trace('create-skip', { hasFace: Boolean(createFace), hasTarget: Boolean(createTarget), creating })
          return
        }
        setCreating(true)
        trace('create-start', { slot, ws: createTarget.id })
        Promise.resolve()
          .then(() => createFace.connectWorkspace(createTarget.id))
          .then(id => {
            trace('create-resolved', { id: String(id).slice(-8) })
            if (!id) throw new Error('宿主没有返回会话 id')
            // 首条消息前它被 stub 过滤挡在列表外，挂起表豁免修剪、
            // 并给窗格一个占位会话对象。
            pendingRef.current.set(id, { project: createTarget.title, at: Date.now() })
            persistPending?.()
            trace('pending-set', { id: String(id).slice(-8), size: pendingRef.current.size })
            setPanes(prev => {
              // connectWorkspace 的宿主语义是「复用工作区已有的空白会话」且没有
              // 强制新建面：连点几个分栏的按钮会解析到同一个空白 id。此时把它
              // 挪到用户点击的槽位（原槽位清空），保证「点哪个分栏，新建页就
              // 出现在哪个分栏」，而不是同一个会话占满三个窗格。
              const from = prev.indexOf(id)
              const at = slot != null && slot < prev.length && prev[slot] === null
                ? slot
                : prev.indexOf(null)
              if (at === -1) return prev
              if (prev[at] === id) return prev
              const next = [...prev]
              if (from !== -1 && from !== at) {
                trace('create-move', { id: String(id).slice(-8), from, to: at })
                next[from] = null
              }
              next[at] = id
              return next
            })
          })
          .catch(error => {
            trace('create-failed', { message: String(error?.message ?? error).slice(0, 120) })
            notify?.(`${T.newSessionFailed}：${error?.message ?? error}`)
          })
          .finally(() => setCreating(false))
      }

      // ── hero 相位工作区下拉的接线 ──────────────────────────────────
      // 宿主工厂契约（slots.ts 的 WorkspaceSelectedHandler）：新建页选中工作区
      // → onWorkspaceSelected(workspaceId, adopt)，实现方负责「解析该工作区的
      // 空白会话并显示到本处」，adopt(newId) 把 composer 草稿搬到新会话
      // （只要求新会话在宿主 sessions store 有 binding——connectWorkspace 解析
      // 即入册，不依赖本面板的 retain）。主视图的实现是 openWorkspace+replaceMain；
      // 嵌入窗格的等价实现是换格。0.21.x 没传这个回调：下拉只改 UI 状态，
      // 消息仍发进创建时所在的工作区（真机实测 bug）。
      const onPickWorkspace = React.useCallback((paneId, paneIndex, workspaceId, adopt) => {
        if (!createFace) return Promise.reject(new Error('uiWorkspace 不可用'))
        return Promise.resolve()
          .then(() => createFace.connectWorkspace(workspaceId))
          .then(newId => {
            if (!newId) throw new Error('宿主没有返回会话 id')
            if (newId === paneId) return newId
            trace('workspace-pick', {
              from: String(paneId).slice(-8), to: String(newId).slice(-8),
              ws: String(workspaceId).slice(-8),
            })
            // 挂起表迁移：旧空白会话退回原工作区（connectWorkspace 的复用语义
            // 之后还会用到它），新会话继承挂起豁免，项目名换成所选工作区。
            try {
              pendingRef?.current?.delete(paneId)
              const wsTitle = (allProjects ?? []).find(p => p.id === workspaceId)?.title
                ?? (projects ?? []).find(p => p.id === workspaceId)?.title
              pendingRef?.current?.set(newId, { project: wsTitle, at: Date.now() })
              persistPending?.()
            } catch { /* 挂起表异常不阻断换格 */ }
            // adopt（宿主 moveDraft）要求新会话已有 binding（宿主 sessions store
            // 的打开态）。主视图是 replaceMain 先开新会话再调 adopt；嵌入窗格的
            // 换格靠 React 异步挂载，此刻 binding 尚不存在——用临时 retain 先行
            // 打开（窗格稍后自己还会 retain，引用计数安全），adopt 完成即释放。
            const c = window.__SESSION_MATRIX_CTX__
            if (typeof adopt === 'function' && c && typeof c.sessions?.retain === 'function') {
              let tmp
              try {
                tmp = c.sessions.retain(newId, { source: 'dsh-session-matrix', facets: { conversation: true } })
                adopt(newId)
              } finally {
                try { tmp?.release?.() } catch { /* already released */ }
              }
            } else {
              adopt?.(newId)
            }
            setPanes(prev => {
              if (prev[paneIndex] !== paneId) return prev
              const next = [...prev]
              // 所选工作区的空白会话已显示在别的窗格：挪移过来（与 create-move
              // 同语义），原窗格清空，避免同一个会话占两格。
              const from = next.indexOf(newId)
              if (from !== -1 && from !== paneIndex) {
                trace('workspace-pick-move', { id: String(newId).slice(-8), from, to: paneIndex })
                next[from] = null
              }
              next[paneIndex] = newId
              return next
            })
            return newId
          })
          .catch(error => {
            trace('workspace-pick-failed', { message: String(error?.message ?? error).slice(0, 120) })
            notify?.(`切换工作区失败：${error?.message ?? error}`)
            throw error // 抛回给工厂：pending 状态复位，下拉回弹到当前工作区
          })
      }, [createFace, setPanes, pendingRef, persistPending, allProjects, projects, notify])

      // Split ratios live in (0,1); the grid turns them into `fr` tracks so both
      // sides stay proportional when the window or the rail resizes.
      const [col, setCol] = React.useState(() => {
        try {
          const v = Number(localStorage.getItem('aw.splitCol'))
          return v > 0.1 && v < 0.9 ? v : 0.5
        } catch { return 0.5 }
      })
      const [rowRatio, setRowRatio] = React.useState(() => {
        try {
          const v = Number(localStorage.getItem('aw.splitRow'))
          return v > 0.1 && v < 0.9 ? v : 0.5
        } catch { return 0.5 }
      })
      const gridRef = React.useRef(null)

      /** Drag one axis; ratio is measured against the grid box, clamped. */
      const startDrag = axis => ev => {
        ev.preventDefault()
        const box = gridRef.current
        if (!box) return
        const rect = box.getBoundingClientRect()
        const move = e => {
          const raw = axis === 'col'
            ? (e.clientX - rect.left) / rect.width
            : (e.clientY - rect.top) / rect.height
          const next = Math.min(0.85, Math.max(0.15, raw))
          if (axis === 'col') {
            setCol(next)
            try { localStorage.setItem('aw.splitCol', String(next)) } catch { /* ignore */ }
          } else {
            setRowRatio(next)
            try { localStorage.setItem('aw.splitRow', String(next)) } catch { /* ignore */ }
          }
        }
        const up = () => {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', up)
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', up, { once: true })
      }

      // `twoCols` adds the vertical divider, `twoRows` the horizontal one, so
      // 3–4 panes are a grid and 1–2 panes a single row.
      const twoCols = panes.length > 1
      const twoRows = panes.length > 2
      // 3 panes: the third spans the full bottom row. 4 panes: a plain 2x2.
      const areaOf = i => {
        if (i === 0) return '1 / 1 / 2 / 2'
        if (i === 1) return '1 / 3 / 2 / 4'
        if (i === 2) return panes.length === 3 ? '3 / 1 / 4 / 4' : '3 / 1 / 4 / 2'
        return '3 / 3 / 4 / 4'
      }

      // Subagents are folded under their nearest main session by default: a
      // flat list of 42 rows (24 of them children) buries the sessions you
      // actually start. Expanded state is per main session.
      const byId = new Map(sessions.map(s => [s.id, s]))
      const mainIds = new Set(sessions.filter(s => s.origin !== 'subagent').map(s => s.id))
      const ownerCache = new Map()
      const ownerOf = sub => {
        if (ownerCache.has(sub.id)) return ownerCache.get(sub.id)
        let cur = sub.parentId
        let owner = null
        for (let guard = 0; cur && guard < 24; guard += 1) {
          if (mainIds.has(cur)) { owner = cur; break }
          cur = byId.get(cur)?.parentId ?? null
        }
        ownerCache.set(sub.id, owner)
        return owner
      }

      const kidsOf = new Map()
      const groups = []
      const byProject = new Map()
      for (const s of sessions) {
        const nested = s.origin === 'subagent' && ownerOf(s)
        if (nested) {
          const owner = ownerOf(s)
          if (!kidsOf.has(owner)) kidsOf.set(owner, [])
          kidsOf.get(owner).push(s)
          continue
        }
        let g = byProject.get(s.project)
        if (!g) { g = { name: s.project, rows: [] }; byProject.set(s.project, g); groups.push(g) }
        g.rows.push(s)
      }
      for (const arr of kidsOf.values()) arr.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))

      // Which main sessions have their subagents unfolded. Persisted, because
      // a collapsed tree that re-collapses on every visit is a small annoyance
      // that adds up when you check the same session ten times an hour.
      //
      // Sort mode sits next to it: a preference, not a filter — it survives
      // reloads and never hides a session.
      const [sort, setSort] = usePersisted('aw.sort', 'ratio',
        v => v === 'ratio' || v === 'recent' || v === 'cost')
      const [expandedIds, setExpandedIds] = usePersisted(
        'aw.expanded', [],
        v => Array.isArray(v) && v.every(x => typeof x === 'string'),
      )

      // One comparator drives both levels, so a subagent list is never in a
      // different order than the list it sits in.
      const order = {
        ratio: (a, b) => (b.ratio ?? -1) - (a.ratio ?? -1),
        recent: (a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0),
        cost: (a, b) => (b.costCny ?? -1) - (a.costCny ?? -1),
      }[sort]
      for (const g of groups) g.rows.sort(order)
      for (const arr of kidsOf.values()) arr.sort(order)

      // Panes are persisted by id, so a session deleted in another window
      // leaves a slot that can never resolve. That cleanup lives in ONE place
      // only — the root-level pruning effect (pending-protected, zombie-swept,
      // traced). A second unguarded prune here used to wipe freshly created
      // blank sessions on every poll: they are stub-filtered out of
      // knownSessions, so `known.has(id)` failed and the pane went back to
      // empty seconds after "新建会话" — invisible to zero-session test
      // environments where this effect early-returns on an empty list.
      const expanded = React.useMemo(() => new Set(expandedIds), [expandedIds])
      // A subagent opened in a pane must be visible even while collapsed.
      const forced = new Set()
      for (const id of openIds) {
        const s = byId.get(id)
        if (s && s.origin === 'subagent') {
          const owner = ownerOf(s)
          if (owner) forced.add(owner)
        }
      }
      const isExpanded = id => expanded.has(id) || forced.has(id)
      const toggle = id => setExpandedIds(prev => (prev.includes(id)
        ? prev.filter(x => x !== id)
        : [...prev, id]))

      // Drag the divider: pointer capture keeps the drag alive outside the
      // grip, and the width is persisted so the layout survives a reload.
      const dragRef = React.useRef(null)
      const [dragging, setDragging] = React.useState(false)

      const onPointerDown = ev => {
        ev.preventDefault()
        dragRef.current = { startX: ev.clientX, startW: railW }
        setDragging(true)
        ev.currentTarget.setPointerCapture?.(ev.pointerId)
      }
      const onPointerMove = ev => {
        const d = dragRef.current
        if (!d) return
        const next = Math.max(200, Math.min(560, d.startW + (ev.clientX - d.startX)))
        onRailW(next)
      }
      const onPointerUp = ev => {
        if (!dragRef.current) return
        dragRef.current = null
        setDragging(false)
        ev.currentTarget.releasePointerCapture?.(ev.pointerId)
      }

      return h('div', { className: 'aw-ws', style: { '--aw-rail': `${railW}px` } }, [
        h('aside', { className: 'aw-rail', key: 'rail' }, [
          h('div', { className: 'aw-rail-h', key: 'h' }, [
            h('div', { className: 'aw-field', key: 's' }, [
              h(Icon, { key: 'i', name: 'search', size: 14 }),
              h('input', {
                key: 'in',
                value: filter.query,
                placeholder: T.search,
                onChange: ev => setFilter({ ...filter, query: ev.target.value }),
              }),
              h('button', {
                key: 'so',
                className: 'aw-sort',
                type: 'button',
                title: `排序：${sortLabel(sort)}（点击换一种）`,
                onClick: () => {
                  const at = SORT.findIndex(x => x[0] === sort)
                  setSort(SORT[(at + 1) % SORT.length][0])
                },
              }, sortLabel(sort)),
            ]),
            h('div', { className: 'aw-chips', key: 'c' }, [
              h('button', {
                key: '__all',
                className: 'aw-chip',
                'aria-pressed': filter.project === '__all',
                onClick: () => setFilter({ ...filter, project: '__all' }),
              }, [h('span', { key: 't' }, T.all), h('span', { key: 'n', className: 'n' }, sessions.length)]),
              projects.map(p => h('button', {
                key: p.title || '__ungrouped',
                className: 'aw-chip',
                title: p.title ? undefined : '这些会话的目录不属于任何工作空间',
                'aria-pressed': filter.project === p.title,
                onClick: () => setFilter({ ...filter, project: p.title }),
              }, [h('span', { key: 't' }, projName(p.title)),
                h('span', { key: 'n', className: 'n' }, p.count)])),
            ]),
          ]),
          h('div', { className: 'aw-rail-list', key: 'l' },
            groups.length ? groups.map(g => h('div', { key: g.name }, [
              h('div', { key: 'g', className: 'aw-rg' }, [
                h('span', { key: 't' }, projName(g.name)),
                h('span', { key: 'l', className: 'line' }),
                h('span', { key: 'c' }, g.rows.length),
              ]),
              g.rows.map(s => {
                const kids = kidsOf.get(s.id) ?? []
                const open = isExpanded(s.id)
                const row = (item, depth) => h('div', {
                  key: item.id,
                  className: `aw-ri${depth ? ' aw-ri-sub' : ''}`,
                  'data-id': item.id,
                  role: 'button',
                  tabIndex: 0,
                  'aria-current': openIds.has(item.id),
                  title: item.title,
                  onKeyDown: ev => {
                    if (ev.key !== 'Enter' && ev.key !== ' ') return
                    ev.preventDefault()
                    ev.currentTarget.click()
                  },
                  onClick: () => {
                    if (openIds.has(item.id)) return
                    setPanes(prev => {
                      const idx = prev.findIndex(p => p === null || p === undefined)
                      const next = [...prev]
                      if (idx >= 0) next[idx] = item.id
                      else next[next.length - 1] = item.id
                      return next
                    })
                  },
                }, [
                  h('span', { key: 'd', className: 'st', style: { background: levelOf(item) } }),
                  h('span', { key: 'b', className: 'body' }, [
                    h('span', { key: 'l1', className: 'l1' }, [
                      item.origin === 'subagent' ? h(Icon, { key: 'i', name: 'sub', size: 11 }) : null,
                      h('span', { key: 't', className: 't' }, item.title),
                    ].filter(Boolean)),
                    h('span', { key: 'l2', className: 'l2' }, [
                      h('span', { key: 'm', style: { flex: '0 0 auto' } },
                        modelLabel(item.model)),
                      h('span', { key: 'bar', className: 'bar' },
                        h('i', {
                          style: {
                            width: `${Math.min(100, (item.ratio ?? 0) * 100)}%`,
                            background: levelOf(item),
                          },
                        })),
                    ]),
                  ]),
                  h('span', { key: 'p', className: 'pc' }, pct(item.ratio)),
                ])

                return h('div', { key: s.id, className: 'aw-rnode' }, [
                  row(s, 0),
                  kids.length ? h('button', {
                    key: 'tg',
                    className: 'aw-rtoggle',
                    'aria-expanded': open,
                    title: open ? '折叠子代理' : '展开子代理',
                    onClick: ev => { ev.stopPropagation(); toggle(s.id) },
                  }, [
                    h('span', { key: 'c', className: `caret${open ? ' open' : ''}` }),
                    `${kids.length} 个子代理`,
                  ]) : null,
                  open ? kids.map(k => row(k, 1)) : null,
                ].filter(Boolean))
              }),
            ])) : h('div', { key: 'e', className: 'aw-empty' }, T.noSession)),
        ]),

        h('button', {
          key: 'grip',
          className: 'aw-grip',
          'data-drag': dragging ? '' : undefined,
          'aria-label': '调整列表宽度',
          title: '拖动调整列表宽度',
          onPointerDown,
          onPointerMove,
          onPointerUp,
          onPointerCancel: onPointerUp,
        }),

        h('div', { className: 'aw-pane-wrap', key: 'wrap' }, [
          h('div', { className: 'aw-toolbar', key: 'tb' }, [
            h('span', { key: 'l', className: 'aw-muted' },
              `${panes.filter(Boolean).length} / ${panes.length} ${panes.length === 1 ? T.paneOne : T.paneCount}`),
            h('div', { className: 'aw-grow', key: 'g' }),
            h('button', {
              key: 'add',
              className: 'aw-btn',
              disabled: full,
              'data-tip': full ? `最多 ${MAX_PANES} 栏` : '增加一栏',
              onClick: () => setPanes(prev => (prev.length >= MAX_PANES ? prev : [...prev, null])),
            }, [h(Icon, { key: 'i', name: 'plus', size: 14 }), T.newPane]),
            panes.length > 1 ? h('button', {
              key: 'rm',
              className: 'aw-btn ghost',
              'data-tip': T.removePane,
              'aria-label': T.removePane,
              onClick: () => setPanes(prev => (prev.length > 1 ? prev.slice(0, -1) : prev)),
            }, [
              h(Icon, { key: 'i', name: 'single', size: 14 }),
              h('span', { key: 't' }, T.removePane),
            ]) : null,
          ].filter(Boolean)),
          h('div', {
            className: 'aw-panes',
            key: 'panes',
            ref: gridRef,
            'data-n': panes.length,
            style: {
              gridTemplateColumns: twoCols ? `${col}fr 5px ${1 - col}fr` : '1fr',
              gridTemplateRows: twoRows ? `${rowRatio}fr 5px ${1 - rowRatio}fr` : '1fr',
            },
          }, [
            ...panes.map((id, i) => {
              const session = sessions.find(s => s.id === id) ?? null
              // 插件新建、还没有第一条消息的会话：stub 过滤把它挡在列表外，
              // 但窗格不能掉回空态。用占位对象把 NativePane 撑起来，会话
              // 一入列就自动换回真数据（key 不变，retain 不重绑）。
              const pending = id ? pendingRef?.current?.get(id) : null
              const paneSession = session ?? (pending ? {
                id,
                title: T.newSession,
                project: pending.project,
                origin: 'user',
                risk: 'ok',
              } : null)
              // blank ⇒ hero：新建页（鲸鱼/工作区/模式选择器）是空白会话的原生
              // 形态。判定分级处理，不能只看 blank 标志——宿主对新会话的 blank
              // 上报可能缺失或滞后，标志一缺窗格就掉回 active 相位、被嵌入探测
              // 当作装载失败拆掉（「新建几秒后自动退出」的根源）：
              //   turns ≥ 1            → active（真聊上了）
              //   blank=true / turns=0 → hero
              //   turns 缺失 + 挂起表  → hero（wire 出现了但投影还没跟上）
              //   turns 缺失 + 非挂起  → active（别人的会话缺数据，不乱渲染）
              let heroCreate = false
              if (paneSession && paneSession.origin !== 'subagent') {
                if (paneSession.turns != null && paneSession.turns > 0) heroCreate = false
                // 实测活动信号：嵌入窗格里已渲染出对话行（工厂自己画的），
                // 说明首条消息已经发生——wire 的 turns/blank 滞后也不能挡。
                else if (liveIds.has(id)) heroCreate = false
                else if (paneSession.blank === true || paneSession.turns === 0) heroCreate = true
                else if (pending) heroCreate = true
                else heroCreate = false
              }
              // 诊断留痕：窗格从 hero 掉回非 hero、或整格掉回空态，都记下
              // 当时的判定依据（turns/blank/pending），远程定位用。
              const prevHero = window.__SMX_PANE_HERO__?.get(id)
              if (window.__SMX_PANE_HERO__ === undefined) {
                window.__SMX_PANE_HERO__ = new Map()
              }
              if (prevHero !== undefined && prevHero !== heroCreate) {
                trace('pane-phase-flip', {
                  pane: i, id, from: prevHero, to: heroCreate,
                  inWire: session != null,
                  blank: session?.blank ?? null,
                  turns: session?.turns ?? null,
                  pending: Boolean(pending),
                })
              }
              window.__SMX_PANE_HERO__.set(id, heroCreate)
              if (!paneSession) trace('pane-empty', { pane: i, id, pending: Boolean(pending) })
              return h('div', {
                key: `slot${i}`,
                className: 'aw-pane-slot',
                style: { gridArea: areaOf(i) },
              }, paneSession
                ? h(NativePane, {
                  // Keyed by session, not by slot: retain/release follows the
                  // session, and switching the session in a pane must rebind.
                  key: id,
                  session: paneSession,
                  kit,
                  th,
                  flash: flashId === id,
                  heroCreate,
                  onLiveTurn,
                  onPickWorkspace,
                  index: i,
                  total: panes.length,
                  onOpenNative,
                  onClose: idx => {
                    // 手动关掉还在挂起期的窗格：清掉挂起条目，别留死键。
                    trace('pending-delete', { id: String(id).slice(-8), reason: 'close' })
                    pendingRef?.current?.delete(id)
                    persistPending?.()
                    setPanes(prev => {
                      const next = prev.filter((_, j) => j !== idx)
                      return next.length ? next : [null]
                    })
                  },
                })
                : h('div', { className: 'aw-pane' }, [
                  h('div', { className: 'aw-veil', key: 'v' }, [
                    h(Icon, { key: 'i', name: 'chat', size: 22 }),
                    h('div', { key: 't', className: 'big' }, T.pickSession),
                    h('div', { key: 'h' }, T.pickSessionHint),
                    // 唯一入口：实心大按钮（.aw-newbtn 有 1.5px 强调色描边），
                    // 点击在本面板内打开原生新建页（hero 相位）。
                    canCreate ? h('button', {
                      key: 'n',
                      className: 'aw-newbtn',
                      type: 'button',
                      disabled: creating,
                      title: T.newSessionTip,
                      onClick: () => createSession(i),
                    }, creating
                      ? h('span', { key: 'b' }, T.newSessionBusy)
                      : [h(Icon, { key: 'i', name: 'plus', size: 16 }), T.newSession]) : null,
                  ]),
                ]))
            }),
            twoCols ? h('div', {
              key: 'vsplit',
              className: 'aw-split',
              'data-split': 'col',
              title: '拖动调整左右宽度',
              onPointerDown: startDrag('col'),
              style: { gridColumn: '2', gridRow: '1 / -1' },
            }) : null,
            twoRows ? h('div', {
              key: 'hsplit',
              className: 'aw-split',
              'data-split': 'row',
              title: '拖动调整上下高度',
              onPointerDown: startDrag('row'),
              style: { gridRow: '2', gridColumn: '1 / -1' },
            }) : null,
          ]),
        ]),
      ])
    }

    /* ══════════════════ handoff ══════════════════ */

    /** File-name stamp for a handoff: 20261117-014526 (local time, to the second). */
    function handoffStamp(when) {
      const pad = n => String(n).padStart(2, '0')
      return `${when.getFullYear()}${pad(when.getMonth() + 1)}${pad(when.getDate())}`
        + `-${pad(when.getHours())}${pad(when.getMinutes())}${pad(when.getSeconds())}`
    }

    /**
     * How far this session is from the point where DSH rewrites its history.
     * @param session - wire DTO.
     * @returns one line of plain text.
     */
    function distanceText(session) {
      const point = compactPoint(session)
      if (!point || session.ratio == null) return '缺少上下文数据'
      const left = Math.round((point.ratio - session.ratio) * session.contextWindow)
      return left >= 0
        ? `距压缩点 ${fmt(left)} tokens`
        : `已越过压缩点 ${fmt(-left)} tokens`
    }

    /**
     * Copy text with two fallbacks.
     *
     * A clipboard write can be refused by the shell's permission handler, and a
     * button that appears to do nothing is worse than no button at all. The last
     * resort leaves the text selected and tells the user to press Ctrl+C.
     * @param text - what to put on the clipboard.
     * @returns `'clipboard' | 'exec' | 'manual'`.
     */
    async function copyToClipboard(text) {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text)
          return 'clipboard'
        }
      } catch { /* fall through */ }
      try {
        const area = document.createElement('textarea')
        area.value = text
        area.setAttribute('readonly', '')
        area.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0'
        document.body.appendChild(area)
        area.select()
        const ok = document.execCommand?.('copy')
        document.body.removeChild(area)
        if (ok) return 'exec'
      } catch { /* fall through */ }
      return 'manual'
    }

    /**
     * The handoff dialog: why, how, which session, and the prompt itself.
     *
     * Deliberately does nothing but copy. It never sends a message, never opens
     * a session, never touches a file — the old agent does the work after the
     * user pastes the prompt, and the user stays in control of every step.
     * @param props - sessions, preset id, pane ids, thresholds, close/copied.
     */
    /**
     * Last line of defence.
     *
     * A throw inside one component took the whole main slot down with
     * `SlotAssemblyError` — the user saw a blank area and no way back. A
     * boundary turns that into a small retry card; the rest of the app keeps
     * running.
     */
    class Boundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }

      static getDerivedStateFromError(error) { return { error } }

      componentDidCatch(error) { console.error('dsh-session-matrix: render failed', error) }

      render() {
        if (!this.state.error) return this.props.children
        return h('div', { className: 'aw-err', key: 'b', style: { margin: 16 } }, [
          h('div', { key: 'a' }, '这一块渲染失败了，其他面板不受影响'),
          h('code', { key: 'b' }, String(this.state.error?.message ?? this.state.error)),
          h('div', { key: 'c', className: 'row' }, [
            h('button', {
              key: 'r',
              className: 'aw-btn',
              type: 'button',
              onClick: () => this.setState({ error: null }),
            }, '重试'),
          ]),
        ])
      }
    }

    function HandoffModal({ sessions, preset, paneIds, th, onClose, onCopied }) {
      const ranked = React.useMemo(
        () => [...sessions].sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1)),
        [sessions],
      )
      const top = ranked.slice(0, 3)
      const [targetId, setTargetId] = React.useState(() => preset || top[0]?.id || null)
      const [raw, setRaw] = React.useState(null)
      const [meta, setMeta] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [text, setText] = React.useState('')
      const [hint, setHint] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const edited = React.useRef(false)
      const areaRef = React.useRef(null)
      const target = sessions.find(s => s.id === targetId) ?? null
      const mark = target ? compactPoint(target) : null
      const warnAt = mark ? mark.ratio * th.warnFactor : null
      const critAt = mark ? mark.ratio * th.criticalFactor : null

      // Fetch at open time, so an edited prompt file takes effect without a
      // rebuild of the browser half.
      React.useEffect(() => {
        let alive = true
        fetch('/api/session-matrix/handoff', { credentials: 'same-origin' })
          .then(res => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
          .then(json => {
            if (!alive) return
            setRaw(json.text)
            setMeta(json)
          })
          .catch(err => { if (alive) setError(String(err?.message ?? err)) })
        return () => { alive = false }
      }, [])

      const rendered = React.useMemo(() => {
        if (!raw) return ''
        const when = new Date()
        // {{SESSION_TITLE}} 是兼容位：0.21.0 起内置模板不再带它，但旧版本插件
        // 生成的模板、以及用户可能自定义的模板里仍有——替换逻辑必须保留，
        // 否则占位符会原样出现在提示词里发给新会话。
        return raw
          .replaceAll('{{SESSION_TITLE}}', target?.title ?? '')
          .replaceAll('{{HANDOFF_ID}}', handoffStamp(when))
          .replaceAll('{{DATE}}', when.toLocaleString('zh-CN', { hour12: false }))
      }, [raw, target])

      React.useEffect(() => {
        edited.current = false
        setText(rendered)
      }, [rendered])

      React.useEffect(() => {
        const onKey = ev => { if (ev.key === 'Escape') onClose() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [onClose])

      const commit = async () => {
        if (busy || !text.trim()) return
        setBusy(true)
        const how = await copyToClipboard(text)
        setBusy(false)
        if (how === 'manual') {
          setHint('剪贴板不可用：文本已全选，按 Ctrl+C 复制')
          const area = areaRef.current
          if (area) { area.focus(); area.select() }
          return
        }
        onCopied(targetId)
      }

      const card = s => {
        const point = compactPoint(s)
        const risk = s.risk === 'crit' ? 'var(--dsw-alias-state-error-primary)'
          : s.risk === 'warn' ? 'var(--dsw-alias-state-warn-primary)'
            : 'var(--dsw-alias-label-tertiary)'
        const used = Math.min(100, (s.ratio ?? 0) * 100)
        const at = point ? Math.min(100, point.ratio * 100) : null
        return h('button', {
          key: s.id,
          className: 'aw-hcard',
          type: 'button',
          'aria-pressed': s.id === targetId,
          title: contextHint(s, th),
          onClick: () => setTargetId(s.id),
        }, [
          h('span', { key: 'h', className: 'aw-hcard-h' }, [
            h('span', { key: 't', className: 't' }, s.title || T.noTitle),
            paneIds.includes(s.id) ? h('span', { key: 'g', className: 'tag' }, '已载入') : null,
            s.firstApproach ? h('span', { key: 'fa', className: 'tag' }, '首次接近 · 未压缩') : null,
            typeof s.compactions === 'number' && s.compactions > 0
              ? h('span', { key: 'k', className: 'tag' }, `已压缩 ${s.compactions} 次`)
              : null,
          ].filter(Boolean)),
          // One bar, two facts: how full it is, and where DSH would compact.
          h('span', { key: 'bar', className: 'aw-hcard-bar' }, [
            h('i', { key: 'f', style: { width: `${used}%`, background: risk } }),
            at == null ? null : h('em', { key: 't', style: { left: `${at}%` } }),
          ].filter(Boolean)),
          h('span', { key: 'r', className: 'aw-hcard-r' }, [
            h('span', { key: 'u', style: { color: risk } }, `已用 ${pct(s.ratio)}`),
            h('span', { key: 'c' }, point ? `压缩点 ${pct(point.ratio)}` : '压缩点未知'),
          ]),
          h('span', { key: 'd', className: 'd' }, distanceText(s)),
        ])
      }

      return h('div', {
        className: 'aw-modal',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': '通用交接提示词',
        onMouseDown: ev => { if (ev.target === ev.currentTarget) onClose() },
      }, h('div', { className: 'aw-modal-c' }, [
        h('div', { className: 'aw-modal-h', key: 'h' }, [
          h(Icon, { key: 'i', name: 'handoff', size: 15 }),
          h('h2', { key: 't' }, T.handoffTitle),
          meta ? h('span', { key: 'v', className: 'aw-ver' }, `协议 ${meta.version} · ${meta.hash}`) : null,
          h('button', {
            key: 'x', className: 'x', type: 'button', title: '关闭', onClick: onClose,
          }, h(Icon, { name: 'close', size: 13 })),
        ]),
        h('div', { className: 'aw-modal-b', key: 'b' }, [
          h('div', { className: 'aw-modal-l', key: 'l' }, [
            h('p', { className: 'aw-hsec', key: 'w1' }, T.whyTitle),
            h('div', { className: 'aw-hp', key: 'w2' }, [
              h('div', { key: 'a' },
                'Agent 干活的时候，上下文会被不断压缩：早期对话换成摘要，路径、命令、报错最先丢。'
                + '压缩了多少次，面板已经帮你数出来了——就是卡片上的「已压缩 N 次」。'),
              h('div', { key: 'b' },
                '我们调研了 Claude Code 社区的经验：同一个会话压缩到第 2 次，'
                + '就说明任务已经超过一个会话该装的量；压到 3 次以上，模型开始忘掉早期的要求和约束，'
                + '硬撑下去会越做越差，甚至反复返工。'),
              h('div', { key: 'c' },
                '所以面板的提示是两条线一起看的：占用率到临界线 = 该收尾当前这一步；'
                + '压缩过 2 次以上再到临界 = 该交接了，开个新会话接着干。'),
              h('div', { key: 'd' },
                '从没压缩过的新会话第一次到临界线不用慌——历史还完整，继续干活就行。'
                + '刚压缩完 10 分钟内摘要最新鲜，提示也会自动放宽。'),
            ]),
            // The three lines the panel paints, computed for the session that is
            // about to receive the prompt — a different model means different
            // numbers, and a hard-coded table would be wrong for half of them.
            h('div', { className: 'aw-tbl', key: 'tbl' }, [
              h('div', { key: 'h', className: 'aw-tbl-h' }, [
                h('span', { key: 'a' }, '阈值'),
                h('span', { key: 'b' }, '含义'),
              ]),
              h('div', { key: 'w', className: 'aw-tbl-r' }, [
                h('span', { key: 'a', className: 'n' }, warnAt ? pct(warnAt) : '压缩点 × 80%'),
                h('span', { key: 'b' }, '标「注意」，还能撑一次较长的回复'),
              ]),
              h('div', { key: 'c', className: 'aw-tbl-r' }, [
                h('span', { key: 'a', className: 'n' }, critAt ? pct(critAt) : '压缩点 × 92%'),
                h('span', { key: 'b' }, '标「临界」，下一次大请求就可能触发压缩'),
              ]),
              h('div', { key: 'p', className: 'aw-tbl-r' }, [
                h('span', { key: 'a', className: 'n' }, mark ? pct(mark.ratio) : '压缩点'),
                h('span', { key: 'b' }, 'DSH 开始把早期对话替换成摘要'),
              ]),
            ]),
            h('div', { className: 'aw-tbl-note', key: 'tn' },
              mark
                ? `按《${target?.title || T.noTitle}》的模型算（${fmt(target?.contextWindow)} 窗口 / `
                  + `${fmt(target?.maxOutputTokens)} 输出预留），换模型数值会变`
                : '这些比例固定，具体数值随模型的窗口和输出预留变化'),
            h('div', { className: 'aw-hp aw-hp-strong', key: 'w3' }, [
              h('div', { key: 'a' },
                h('b', { key: 'b' },
                  '压缩之后，早期的对话只剩摘要，路径、命令、报错这些细节一般留不下来。'
                  + '接手的人要接着做，只能重新找。')),
              h('div', { key: 'b' },
                h('b', { key: 'b' },
                  '交接是在压缩之前，把目标、进度、关键文件、已否决的方案写成文件，'
                  + '新会话读文件接着做。')),
            ]),
            h('p', { className: 'aw-hsec', key: 'o1' }, [
              T.targetTitle,
              h('span', { key: 's', className: 'aw-hsec-sub' }, '离压缩线最近的会话'),
            ]),
            top.map(card),
            // 「其他会话…」下拉已移除：交接对象只保留上面按「离压缩线最近」排好的
            // 四张卡片（用户反馈这个下拉框多余）。要换任意会话，去工作区选中它
            // 再打开交接即可——选中的会话会成为这里的第一张卡。
          ].filter(Boolean)),
          h('div', { className: 'aw-modal-r', key: 'r' }, [
            h('div', { className: 'lab', key: 'l' }, '提示词（可编辑，改完再复制）'),
            error
              ? h('div', { className: 'aw-hp', key: 'e' }, `读取提示词失败：${error}`)
              : h('textarea', {
                key: 't',
                ref: areaRef,
                value: text,
                spellCheck: false,
                'aria-label': '交接提示词',
                onChange: ev => { edited.current = true; setText(ev.target.value) },
              }),
          ]),
        ]),
        h('div', { className: 'aw-modal-f', key: 'f' }, [
          h('div', { className: 'aw-fnote', key: 'n' }, [
            h('div', { key: 'a' }, hint || T.handoffNote),
            hint ? null : h('div', { key: 'b', className: 'sub' },
              '复制 → 回本会话发送 → 它给出接管消息 → 新会话粘贴'),
          ].filter(Boolean)),
          h('button', { key: 'c', className: 'aw-btn ghost', type: 'button', onClick: onClose }, '关闭'),
          h('button', {
            key: 'p',
            className: 'aw-btn primary',
            type: 'button',
            disabled: busy || !text.trim(),
            onClick: commit,
          }, busy ? '复制中…' : '复制'),
        ]),
      ]))
    }

    /* ══════════════════ workbench shell ══════════════════ */

    /**
     * State that has to survive the panel being unmounted.
     *
     * DSH unmounts a panel when you switch to another one, so plain `useState`
     * drops the active view and the selected node — which is why coming back
     * from anywhere reset the cockpit to the workspace with nothing selected.
     * localStorage is per machine, already used for panes / rail width / zoom.
     * @param key - storage key.
     * @param initial - value (or factory) when nothing usable is stored.
     * @param valid - predicate that rejects stale or hand-edited values.
     * @returns `[value, setValue]`, same shape as `useState`.
     */
    function usePersisted(key, initial, valid) {
      const [value, setValue] = React.useState(() => {
        try {
          const raw = localStorage.getItem(key)
          if (raw != null) {
            const parsed = JSON.parse(raw)
            if (!valid || valid(parsed)) return parsed
          }
        } catch { /* private mode, or a value written by an older build */ }
        return typeof initial === 'function' ? initial() : initial
      })
      const live = React.useRef(value)
      live.current = value
      const set = React.useCallback(next => {
        const resolved = typeof next === 'function' ? next(live.current) : next
        live.current = resolved
        setValue(resolved)
        try { localStorage.setItem(key, JSON.stringify(resolved)) } catch { /* private mode */ }
      }, [key])
      return [value, set]
    }

    const isView = v => v === 'workspace' || v === 'cockpit'
    const isFilter = v => Boolean(v) && typeof v.project === 'string' && typeof v.query === 'string'
    const isSelected = v => v === null || typeof v === 'string'
    /* ══════════════════ 文件预览弹窗 ══════════════════ */

    /*
     * 为什么不是「把原生右栏搬进弹窗」：`rightbar.session` 归 sidebar-right
     * 所有，框架只授权 owner 自己渲染（ui-slots 的 SlotOwnershipError），
     * 第三方 entry 拿不到那个 renderSlot。而原生右栏的会话表面，只有
     * AppFrame 右列会挂载 —— 本插件占了整块 `main`，那个表面结构上不存在，
     * 所以连 `openResource(destination:'float')` 也会抛 no session surface。
     *
     * 能复用的就复用到极致：数据走 `remote:workspaceFiles`（旧键 `remote.workspaceFiles`，和原生预览
     * 完全同一条 Host 管线，按会话鉴权，不自己拼路径），宿主给的字节直接
     * 交给浏览器原生渲染器（图片原样、PDF 用 Chromium 内置阅读器、HTML 沙箱），
     * 文本类自己排版。确实需要原生整套能力时，退回「在原生界面打开」。
     */

    const PV_IMAGE = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif', 'svg'])
    const PV_PDF = new Set(['pdf'])
    const PV_HTML = new Set(['html', 'htm'])
    const PV_MD = new Set(['md', 'markdown', 'mdx'])
    const PV_TEXT = new Set([
      'txt', 'log', 'csv', 'tsv', 'json', 'jsonl', 'yaml', 'yml', 'toml', 'ini', 'conf', 'cfg', 'env',
      'lock', 'gitignore', 'editorconfig', 'properties', 'srt', 'vtt',
    ])
    const PV_CODE = new Set([
      'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'kts', 'c', 'h',
      'hpp', 'cpp', 'cc', 'cs', 'php', 'sh', 'bash', 'zsh', 'fish', 'ps1', 'bat', 'cmd', 'sql',
      'css', 'scss', 'less', 'styl', 'xml', 'svg', 'vue', 'svelte', 'astro', 'swift', 'lua', 'pl',
      'r', 'dart', 'scala', 'gradle', 'dockerfile', 'makefile', 'tex', 'proto', 'graphql',
    ])
    const PV_MIME = {
      png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
      webp: 'image/webp', bmp: 'image/bmp', ico: 'image/x-icon', avif: 'image/avif', svg: 'image/svg+xml',
    }

    /**
     * Host's workspace-file endpoint.
     *
     * Components run outside the inject scope, and a bare `ctx.get('remote')`
     * then fails on the namespace property, so the face is taken from the dotted
     * service name once and reused. It is the same endpoint the native preview
     * calls, which is why the plugin needs no filesystem of its own.
     */
    let HOST_CTX = null
    let REMOTE_FILES = null

    /**
     * Resolve the file endpoint, waiting out the short window where a panel is
     * mounted before the Remote carrier finishes wiring.
     * @param wait - when truthy, poll for up to ~1.8s instead of answering now.
     * @returns the face, or null when the host never publishes it.
     */
    function filesFace(wait) {
      const peek = () => {
        if (REMOTE_FILES) return REMOTE_FILES
        try {
          const get = HOST_CTX && typeof HOST_CTX.get === 'function' ? HOST_CTX.get.bind(HOST_CTX) : null
          const face = get ? getRemote(get, 'remote:workspaceFiles', 'remote.workspaceFiles') : null
          if (face && typeof face.read === 'function') REMOTE_FILES = face
        } catch { /* 宿主未就绪 */ }
        return REMOTE_FILES
      }
      if (peek() || !wait) return peek()
      return new Promise(resolve => {
        const started = Date.now()
        const poll = () => {
          if (peek()) { resolve(REMOTE_FILES); return }
          if (Date.now() - started > 1800) { resolve(null); return }
          setTimeout(poll, 120)
        }
        setTimeout(poll, 120)
      })
    }

    /**
     * Cordis 0.4 起关联服务键用 `:`（`remote:workspaceFiles` / `remote:session`），
     * 旧宿主仍用 `.`。当前版本对旧键有静默兼容，但后续破坏性版本会移除——
     * 所以新键优先、旧键兜底，一个安装包跨 0.2.2 / 0.3.x / 0.4.x 都能取到同一能力。
     */
    function getRemote(get, colonKey, dotKey) {
      let face = null
      try { face = get(colonKey) } catch { /* 宿主未就绪或旧版本 */ }
      if (!face) {
        try { face = get(dotKey) } catch { /* 旧宿主无新键 */ }
      }
      return face
    }

    /*
     * 「打开所在文件夹」的宿主能力，两代接口都要接：
     *   - 0.2.3-alpha.3 起（含 0.3.x / 0.4.x）：原生文件操作迁到 `remote:desktopFiles`
     *     （旧键 `remote.desktopFiles`），方法 `open({ path, action: 'reveal' })`
     *     与 `canOpen()`；`remote.session.openWorkspacePath` 已从 0.4.0-alpha.1 移除。
     *   - 更老的宿主（0.2.2 ~ 0.2.3-alpha.2）：只有
     *     `remote:session.openWorkspacePath` / `canOpenWorkspacePath`。
     * 新面优先、旧面兜底；键名同时试 `remote:`（Cordis 0.4）与 `remote.`（旧宿主）。
     * 都没有时按钮给一句人话，不假装成功。
     */
    let REVEAL_FACE = null
    function revealFace(wait) {
      const peek = () => {
        if (REVEAL_FACE) return REVEAL_FACE
        try {
          const get = HOST_CTX && typeof HOST_CTX.get === 'function' ? HOST_CTX.get.bind(HOST_CTX) : null
          if (!get) return null
          const carrier = (() => { try { return get('remote') } catch { return null } })()
          // ① desktopFiles（0.2.3-alpha.3+ / 0.3.x / 0.4.x）
          let face = getRemote(get, 'remote:desktopFiles', 'remote.desktopFiles')
          if (!face || typeof face.open !== 'function') {
            face = carrier && (carrier.desktopFiles || (carrier.namespaces && carrier.namespaces.desktopFiles))
          }
          if (face && typeof face.open === 'function') {
            REVEAL_FACE = {
              legacy: false,
              open: req => face.open(req),
              canOpen: typeof face.canOpen === 'function' ? () => face.canOpen() : null,
            }
            return REVEAL_FACE
          }
          // ② 老宿主：session.openWorkspacePath
          face = getRemote(get, 'remote:session', 'remote.session')
          if (!face || typeof face.openWorkspacePath !== 'function') {
            face = carrier && (carrier.session || (carrier.namespaces && carrier.namespaces.session))
          }
          if (face && typeof face.openWorkspacePath === 'function') {
            REVEAL_FACE = {
              legacy: true,
              open: req => face.openWorkspacePath(req),
              canOpen: typeof face.canOpenWorkspacePath === 'function' ? () => face.canOpenWorkspacePath() : null,
            }
            return REVEAL_FACE
          }
        } catch { /* 宿主未就绪或旧版本 */ }
        return REVEAL_FACE
      }
      if (peek() || !wait) return peek()
      // 与 filesFace 一样等 Remote carrier 接好，最长 ~1.8s。
      return new Promise(resolve => {
        const started = Date.now()
        const poll = () => {
          if (peek()) { resolve(REVEAL_FACE); return }
          if (Date.now() - started > 1800) { resolve(null); return }
          setTimeout(poll, 120)
        }
        setTimeout(poll, 120)
      })
    }

    /**
     * Decode HTML bytes the way a person expects: UTF-8 first, GBK when the
     * bytes clearly are not — a file without `<meta charset>` would otherwise be
     * read as latin-1 and show 乱码.
     * @param bytes - native file bytes.
     * @returns decoded source.
     */
    function pvDecode(bytes) {
      const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
      let text = ''
      try { text = new TextDecoder('utf-8', { fatal: false }).decode(view) } catch { text = '' }
      const broken = (text.match(/\uFFFD/g) || []).length
      if (broken > Math.max(2, text.length * 0.005)) {
        try { text = new TextDecoder('gbk').decode(view) } catch { /* keep utf-8 */ }
      }
      return text
    }

    /** Split a path into its base name and lower-case extension. */
    function pvParts(path) {
      const text = String(path || '')
      const cut = Math.max(text.lastIndexOf('/'), text.lastIndexOf('\\'))
      const base = cut >= 0 ? text.slice(cut + 1) : text
      const dot = base.lastIndexOf('.')
      return { base, ext: dot > 0 ? base.slice(dot + 1).toLowerCase() : '' }
    }

    /** Human byte size; empty when the Host did not report one. */
    function pvSize(n) {
      if (typeof n !== 'number' || !isFinite(n) || n < 0) return ''
      if (n < 1024) return `${n} B`
      if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
      return `${(n / 1024 / 1024).toFixed(1)} MB`
    }

    /*
     * Markdown 解析（预览层自用）
     *
     * 只覆盖读文档需要的那一撮：ATX / Setext 标题、列表（含任务项与一层嵌套）、
     * GFM 表格（含对齐）、引用、围栏代码、分隔线、图片、行内样式。
     * 刻意不做 HTML 透传：预览是只读的，文件里的标签没有理由被当成页面执行。
     */
    /* --- pv parser begin --- */

    /** Split a table row into cells, honouring `\|` escapes. */
    function pvCells(line) {
      const text = String(line).trim().replace(/^\|/, '').replace(/\|$/, '')
      const cells = []
      let buf = ''
      for (let i = 0; i < text.length; i += 1) {
        const ch = text[i]
        if (ch === '\\' && text[i + 1] === '|') { buf += '|'; i += 1; continue }
        if (ch === '|') { cells.push(buf.trim()); buf = ''; continue }
        buf += ch
      }
      cells.push(buf.trim())
      return cells
    }

    /** `:--` / `:-:` / `--:` → left / center / right. */
    function pvAlign(cell) {
      const text = String(cell || '').trim()
      if (/^:-+:$/.test(text)) return 'center'
      if (/^-+:$/.test(text)) return 'right'
      return 'left'
    }

    /**
     * Join source lines the way CommonMark reads them: a soft wrap becomes one
     * space, two trailing spaces keep a hard break.
     * @param parts - raw lines of one block.
     * @returns the block's inline source.
     */
    function pvJoin(parts) {
      let out = ''
      for (let i = 0; i < parts.length; i += 1) {
        const body = parts[i].trim()
        if (i === 0) { out = body; continue }
        out += (/ {2,}$/.test(parts[i - 1]) ? '\n' : ' ') + body
      }
      return out
    }

    /** A delimiter row: `|---|:--:|---:|`, pipes optional at both ends. */
    const PV_DELIM = /^\s*\|?\s*:?-{1,}:?\s*(?:\|\s*:?-{1,}:?\s*)*\|?\s*$/
    // 列表续行遇到这些块级结构必须停，否则标题 / 引用 / 围栏 / 表格会被
    // 并进上一个列表项，整块内容从渲染结果里消失。
    const PV_BLOCK_START = /^(#{1,6}\s|>|```|~~~|\s*(?:[-*_]\s*){3,}\s*$|\s*\|.*\|\s*$)/

    /** Resolve a document-relative reference against the file that names it. */
    function pvResolve(baseFile, rel) {
      const raw = String(rel || '').replace(/\\/g, '/')
      if (/^[A-Za-z]:\//.test(raw) || raw.startsWith('/')) return raw
      const base = String(baseFile || '').replace(/\\/g, '/')
      const slash = base.lastIndexOf('/')
      const dir = slash >= 0 ? base.slice(0, slash) : ''
      const parts = `${dir}/${raw}`.split('/')
      const out = []
      for (const part of parts) {
        if (!part || part === '.') continue
        if (part === '..') { out.pop(); continue }
        out.push(part)
      }
      return out.join('/')
    }

    /**
     * One image inside prose. Remote sources load directly; a relative path is
     * resolved against the Markdown file and read through the same Host endpoint
     * the document itself came from, so nothing is fetched behind the session's back.
     */
    function PvPic({ src, alt, media }) {
      const [url, setUrl] = React.useState('')
      const [failed, setFailed] = React.useState(false)
      React.useEffect(() => {
        let alive = true
        let made = ''
        if (/^(https?:|data:|blob:)/i.test(src)) { setUrl(src); return () => {} }
        const files = filesFace()
        if (!files || !media || !media.sessionId) { setFailed(true); return () => {} }
        const absolute = pvResolve(media.filePath || '', src)
        files.readBytes(media.sessionId, absolute, {}).then(result => {
          if (!alive) return
          if (!result || result.ok !== true) { setFailed(true); return }
          const ext = (/\.([A-Za-z0-9]+)$/.exec(absolute) || [])[1]
          const type = PV_MIME[String(ext || '').toLowerCase()] || 'application/octet-stream'
          made = URL.createObjectURL(new Blob([result.value.data], { type }))
          setUrl(made)
        }, () => { if (alive) setFailed(true) })
        return () => { alive = false; if (made) URL.revokeObjectURL(made) }
      }, [src, media && media.filePath])
      if (failed) return h('span', { className: 'aw-pv-imgph' }, `图片：${alt || src}`)
      if (!url) return h('span', { className: 'aw-pv-imgph' }, `图片加载中：${alt || src}`)
      return h('img', { className: 'aw-pv-inline-img', src: url, alt })
    }

    /**
     * 预览里的链接只放行能安全打开的协议。宿主会过滤 javascript:/data:，
     * 但我们自己画的预览层没有那层保护，必须在这里挡住。
     */
    function pvSafeHref(value) {
      const raw = String(value == null ? '' : value).trim()
      if (!raw) return '#'
      try {
        const u = new URL(raw, 'http://localhost/')
        return /^(https?:|mailto:|dsh-resource:)$/.test(u.protocol) ? raw : '#'
      } catch { return '#' }
    }

    /**
     * Inline Markdown: code spans, images, links, bold, strike, bare URLs, hard breaks.
     * @param text - one block's inline source; `\n` becomes a hard break.
     * @param prefix - React key prefix.
     * @param media - `{ sessionId, filePath }` for document-relative images.
     * @returns nodes; plain text when nothing matches.
     */
    function pvInline(text, prefix, media) {
      const source = String(text == null ? '' : text)
      const lines = source.split('\n')
      const render = (line, lineKey) => {
        const out = []
        const re = /(`[^`\n]+`)|(!\[[^\]\n]*\]\([^)\s]+\))|(\[[^\]\n]*\]\([^)\s]+\))|(\*\*[^*\n]+\*\*)|(~~[^~\n]+~~)|(?:^|(?<=[\s(（]))(https?:\/\/[^\s<>)]+)/g
        let last = 0
        let m
        let i = 0
        while ((m = re.exec(line))) {
          if (m.index > last) out.push(line.slice(last, m.index))
          const token = m[0]
          const key = `${lineKey}#${i}`
          i += 1
          if (token.startsWith('`')) {
            out.push(h('code', { key, className: 'aw-pv-ic' }, token.slice(1, -1)))
          } else if (token.startsWith('![')) {
            const pic = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(token)
            out.push(h(PvPic, { key, src: pic ? pic[2] : '', alt: pic ? pic[1] : '', media }))
          } else if (token.startsWith('[')) {
            const link = /^\[([^\]]*)\]\(([^)\s]+)\)$/.exec(token)
            out.push(h('a', {
              key, className: 'aw-pv-a', href: link ? pvSafeHref(link[2]) : '#', target: '_blank', rel: 'noreferrer noopener',
            }, (link && (link[1] || link[2])) || token))
          } else if (token.startsWith('**')) {
            out.push(h('strong', { key }, token.slice(2, -2)))
          } else if (token.startsWith('~~')) {
            out.push(h('del', { key }, token.slice(2, -2)))
          } else {
            out.push(h('a', { key, className: 'aw-pv-a', href: token, target: '_blank', rel: 'noreferrer noopener' }, token))
          }
          last = m.index + token.length
        }
        if (last < line.length) out.push(line.slice(last))
        return out.length ? out : [line]
      }
      const nodes = []
      lines.forEach((line, index) => {
        if (index > 0) nodes.push(h('br', { key: `${prefix}br${index}` }))
        nodes.push(...render(line, `${prefix}l${index}`))
      })
      return nodes
    }

    /**
     * Minimal GFM blocks: headings, lists (task items, one nesting level), tables,
     * quotes, fences, rules, paragraphs. Never throws on malformed input.
     * @param lines - the file's lines, in order.
     * @param media - `{ sessionId, filePath }` for document-relative images.
     * @returns block nodes.
     */
    function pvMarkdown(lines, media) {
      const nodes = []
      let i = 0
      let key = 0
      const nextKey = tag => `${tag}${key++}`

      // 文首 YAML frontmatter：渲染成字段卡片，别把它当成一条分隔线加正文
      if (lines.length > 2 && lines[0].trim() === '---') {
        let close = -1
        for (let j = 1; j < Math.min(lines.length, 200); j += 1) {
          if (lines[j].trim() === '---') { close = j; break }
        }
        const fields = close > 0 ? lines.slice(1, close).filter(l => l.trim()) : []
        const shaped = fields.length > 0 && fields.every(l => /^[\w.-]+\s*:/.test(l.trim()))
        if (close > 0 && shaped) {
          nodes.push(h('div', { key: nextKey('fm'), className: 'aw-pv-fm' },
            fields.map((line, index) => {
              const at = line.indexOf(':')
              const name = line.slice(0, at).trim()
              const value = line.slice(at + 1).trim()
              return h('div', { key: `fm${index}`, className: 'aw-pv-fm-row' }, [
                h('span', { key: 'k', className: 'aw-pv-fm-k' }, name),
                h('span', { key: 'v', className: 'aw-pv-fm-v' }, pvInline(value, `fm${index}`, media)),
              ])
            })))
          i = close + 1
        }
      }
      while (i < lines.length) {
        const line = lines[i]
        const fence = /^\s*(```|~~~)\s*([\w+#-]*)\s*$/.exec(line)
        if (fence) {
          const lang = fence[2]
          const mark = fence[1]
          const body = []
          i += 1
          const close = new RegExp(`^\\s*${mark}\\s*$`)
          while (i < lines.length && !close.test(lines[i])) { body.push(lines[i]); i += 1 }
          i += 1
          nodes.push(h('pre', { key: nextKey('f'), className: 'aw-pv-pre' }, [
            lang ? h('span', { key: 'l', className: 'aw-pv-lang' }, lang) : null,
            h('code', { key: 'c' }, pvHighlight(body, lang)),
          ].filter(Boolean)))
          continue
        }
        if (!line.trim()) { i += 1; continue }

        // 表格：本行有竖线，下一行是分隔行
        if (line.includes('|') && i + 1 < lines.length && lines[i + 1].includes('|') && lines[i + 1].includes('-') && PV_DELIM.test(lines[i + 1])) {
          const head = pvCells(line)
          const aligns = pvCells(lines[i + 1]).map(pvAlign)
          i += 2
          const rows = []
          while (i < lines.length && lines[i].trim() && lines[i].includes('|')) { rows.push(pvCells(lines[i])); i += 1 }
          const cell = (tag, text, ci, rowKey) => h(tag, {
            key: `${rowKey}c${ci}`,
            style: { textAlign: aligns[ci] || 'left' },
          }, pvInline(text, `${rowKey}c${ci}`, media))
          nodes.push(h('div', { key: nextKey('tw'), className: 'aw-pv-tw' },
            h('table', { className: 'aw-pv-table' }, [
              h('thead', { key: 'h' }, h('tr', null, head.map((text, ci) => cell('th', text, ci, 'th')))),
              h('tbody', { key: 'b' }, rows.map((cells, ri) => h('tr', { key: `r${ri}` },
                cells.map((text, ci) => cell('td', text, ci, `r${ri}`))))),
            ])))
          continue
        }

        const head = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line)
        if (head) {
          const level = Math.min(head[1].length, 4)
          nodes.push(h(`h${level}`, { key: nextKey('h'), className: 'aw-pv-h' }, pvInline(head[2], nextKey('hi'), media)))
          i += 1
          continue
        }

        // Setext：正文行下面紧跟 === 或 ---
        if (i + 1 < lines.length && /^\s*(=+|-+)\s*$/.test(lines[i + 1]) && !/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) {
          const level = /=/.test(lines[i + 1]) ? 1 : 2
          nodes.push(h(`h${level}`, { key: nextKey('h'), className: 'aw-pv-h' }, pvInline(line.trim(), nextKey('hi'), media)))
          i += 2
          continue
        }

        if (/^\s*(?:[-*_]\s*){3,}$/.test(line)) {
          nodes.push(h('hr', { key: nextKey('r'), className: 'aw-pv-hr' }))
          i += 1
          continue
        }

        if (/^\s*>/.test(line)) {
          const quote = []
          while (i < lines.length && /^\s*>/.test(lines[i])) { quote.push(lines[i].replace(/^\s*>\s?/, '')); i += 1 }
          nodes.push(h('blockquote', { key: nextKey('q'), className: 'aw-pv-quote' }, pvInline(pvJoin(quote), nextKey('qi'), media)))
          continue
        }

        const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line)
        if (item) {
          const ordered = /\d/.test(item[2])
          const items = []
          while (i < lines.length) {
            const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i])
            if (!m) break
            const indent = m[1].replace(/\t/g, '  ').length
            let text = m[3]
            let task = null
            const box = /^\[([ xX])\]\s+(.*)$/.exec(text)
            if (box) { task = box[1].toLowerCase() === 'x'; text = box[2] }
            items.push({ level: indent >= 2 ? 1 : 0, task, text })
            i += 1
            // 缩进的续行并入当前项，列表不会因为折行断掉
            while (i < lines.length && lines[i].trim() && !/^(\s*)([-*+]|\d+[.)])\s+/.test(lines[i]) && !PV_BLOCK_START.test(lines[i])) {
              items[items.length - 1].text += ` ${lines[i].trim()}`
              i += 1
            }
          }
          const root = []
          let parent = null
          for (const it of items) {
            if (it.level === 0 || !parent) { parent = { ...it, children: [] }; root.push(parent) }
            else parent.children.push(it)
          }
          const renderItem = (it, id, withChildren) => h('li', {
            key: `li${id}`, className: it.task === null ? undefined : 'aw-pv-task',
          }, [
            it.task === null ? null : h('input', {
              key: 'c', type: 'checkbox', checked: it.task, readOnly: true, disabled: true,
              className: 'aw-pv-check',
            }),
            h('span', { key: 't' }, pvInline(it.text, `li${id}`, media)),
            withChildren && it.children.length
              ? h(ordered ? 'ol' : 'ul', { key: 's', className: 'aw-pv-list' },
                it.children.map((child, ci) => renderItem(child, `${id}-${ci}`, false)))
              : null,
          ].filter(Boolean))
          nodes.push(h(ordered ? 'ol' : 'ul', { key: nextKey('l'), className: 'aw-pv-list' },
            root.map((it, id) => renderItem(it, id, true))))
          continue
        }

        const para = []
        while (
          i < lines.length && lines[i].trim()
          && !/^(#{1,6}\s|\s*(?:```|~~~)|\s*>|\s*(?:[-*+]|\d+[.)])\s+|\s*(?:[-*_]\s*){3,}$)/.test(lines[i])
        ) {
          // Setext 下划线属于标题，不属于段落
          if (para.length && /^\s*(=+|-+)\s*$/.test(lines[i])) break
          para.push(lines[i])
          i += 1
        }
        if (!para.length) { i += 1; continue }
        nodes.push(h('p', { key: nextKey('p'), className: 'aw-pv-p' }, pvInline(pvJoin(para), nextKey('pi'), media)))
      }
      return nodes
    }
    /* --- pv parser end --- */

    /* --- pv highlight begin --- */
    /*
     * 语法着色：宿主原生用 shiki，配色挂在 --shiki-token-* 上（ui-theme 注入的
     * 全局样式）。第三方 entry 拿不到 shiki 模块，但可以复用同一组 CSS 变量，
     * 深浅主题就跟原生同步切换。这里只做「分成语义 token」的脏活：一个轻量
     * sticky-regex 扫描器，逐行输出带 class 的 span；不引依赖、不碰 DOM。
     *
     * token 类别对齐 shiki 的 palette：cm=comment st=string cn=constant
     * kw=keyword pa=parameter fn=function pu=punctuation lk=link。
     */
    const PV_HL_RULES = {
      js: [
        ['cm', /\/\/[^\n]*|\/\*[\s\S]*?\*\//y], ['cm', /\/\*/y, '*/'],
        ['st', /`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/y],
        ['kw', /\b(?:as|async|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|enum|export|extends|finally|for|from|function|get|if|implements|import|in|instanceof|interface|let|new|of|package|private|protected|public|return|set|static|super|switch|this|throw|try|type|typeof|var|void|while|with|yield)\b/y],
        ['cn', /\b(?:true|false|null|undefined|NaN|Infinity)\b|\b(?:0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)\b/y],
        ['fn', /\b[A-Za-z_$][\w$]*(?=\s*\()|@[A-Za-z_$][\w$]*/y],
        ['cn', /\b[A-Z][A-Za-z0-9_]*\b/y],
        ['pu', /=>|===|!==|==|!=|<=|>=|&&|\|\||\?\?|\+\+|--|[-+*/%<>!&|^~?:.=;,.()[\]{}]/y],
      ],
      py: [
        ['cm', /#[^\n]*/y],
        ['st', /"""[\s\S]*?"""|'''[\s\S]*?'''|[rRuUfFbB]?'(?:\\.|[^'\\])*'|[rRuUfFbB]?"(?:\\.|[^"\\])*"/y],
        ['kw', /\b(?:and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)\b/y],
        ['cn', /\b(?:True|False|None|NotImplemented|Ellipsis)\b|\b\d[\d_]*(?:\.\d+)?\b/y],
        ['fn', /@[A-Za-z_]\w*|\b[A-Za-z_]\w*(?=\s*\()/y],
        ['pu', /[-+*/%<>!&|^~:=;,.()[\]{}@]/y],
      ],
      json: [
        ['pa', /"(?:\\.|[^"\\])*"(?=\s*:)/y],
        ['st', /"(?:\\.|[^"\\])*"/y],
        ['cn', /\b(?:true|false|null)\b|-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/y],
        ['pu', /[:{}\[\],]/y],
      ],
      css: [
        ['cm', /\/\*[\s\S]*?\*\//y],
        ['st', /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/y],
        ['cn', /#[\da-fA-F]{3,8}\b|-?\b\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms|deg|fr)?\b/y],
        ['kw', /\b(?:important|inherit|initial|unset|auto|none|solid|dashed|block|flex|grid|absolute|relative|fixed)\b/y],
        ['fn', /[\w-]+(?=\()/y],
        ['pa', /[\w-]+(?=\s*:)/y],
        ['pu', /[{}:;,.()>#+*~]/y],
      ],
      markup: [
        ['cm', /<!--[\s\S]*?-->|<\?[\s\S]*?\?>/y],
        ['cm', /\/\*/y, '*/'],
        ['st', /"(?:[^"]*)"|'(?:[^']*)'/y],
        ['kw', /<\/?[\w:-]+|\/?>/y],
        ['pa', /[\w:-]+(?==)/y],
        ['cn', /&[\w#]+;/y],
        ['pu', /[=/]/y],
      ],
      sh: [
        ['cm', /#[^\n]*/y],
        ['st', /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/y],
        ['pa', /\$\{?\w+\}?|\$[?@#*!$0-9]/y],
        ['kw', /\b(?:if|then|else|elif|fi|for|in|do|done|while|until|case|esac|function|select|time|local|export|source|return|break|continue)\b/y],
        ['cn', /\b(?:true|false)\b|\b\d+\b/y],
        ['pu', /[|&;()<>={}[\]]+/y],
      ],
      sql: [
        ['cm', /--[^\n]*|\/\*[\s\S]*?\*\//y],
        ['st', /'(?:''|[^'])*'/y],
        ['kw', /\b(?:SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|ON|AS|GROUP|BY|ORDER|HAVING|LIMIT|OFFSET|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|VIEW|INDEX|DROP|ALTER|ADD|COLUMN|PRIMARY|KEY|FOREIGN|REFERENCES|UNIQUE|NOT|NULL|AND|OR|IN|LIKE|BETWEEN|IS|DISTINCT|COUNT|SUM|AVG|MIN|MAX|CASE|WHEN|THEN|ELSE|END|UNION|ALL|WITH|RECURSIVE|ASC|DESC)\b/iy],
        ['fn', /\b\w+(?=\s*\()/y],
        ['cn', /\b\d+(?:\.\d+)?\b|\b(?:TRUE|FALSE)\b/iy],
        ['pu', /[,;().=*+\-/%<>|]/y],
      ],
      yaml: [
        ['cm', /#[^\n]*/y],
        ['st', /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/y],
        ['pa', /[\w.-]+(?=\s*:)/y],
        ['kw', /\b(?:true|false|null|yes|no|on|off|~)\b/iy],
        ['cn', /\b\d+(?:\.\d+)?\b/y],
        ['pu', /[:{}\[\],-]/y],
      ],
      clike: [
        ['cm', /\/\/[^\n]*|\/\*[\s\S]*?\*\//y], ['cm', /\/\*/y, '*/'],
        ['st', /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/y],
        ['kw', /\b(?:abstract|as|assert|auto|bool|break|byte|case|catch|char|class|const|continue|default|defer|delete|do|double|else|enum|extends|final|finally|float|for|foreach|func|function|goto|if|implements|import|in|instanceof|int|interface|long|namespace|native|new|operator|override|package|private|protected|public|return|short|signed|sizeof|static|struct|super|switch|synchronized|template|this|throw|throws|try|typedef|typename|union|unsigned|using|var|virtual|void|volatile|while)\b/y],
        ['cn', /\b(?:true|false|null|nullptr|nil)\b|\b(?:0[xX][\da-fA-F]+|\d+(?:\.\d+)?[fFlLuU]?)\b/y],
        ['fn', /\b[A-Za-z_]\w*(?=\s*\()/y],
        ['pu', /::|->|=>|<<|>>|<=|>=|==|!=|&&|\|\||\+\+|--|[-+*/%<>!&|^~?:.=;,.()[\]{}]/y],
      ],
      php: [
        ['kw', /<\?php|\?>/iy],
        ['cm', /\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\//y], ['cm', /\/\*/y, '*/'],
        ['st', /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/y],
        ['pa', /\$[A-Za-z_]\w*/y],
        ['kw', /\b(?:abstract|array|as|break|case|catch|class|const|continue|default|do|echo|else|elseif|endforeach|endif|extends|final|finally|for|foreach|function|global|if|implements|include|instanceof|interface|namespace|new|print|private|protected|public|require|return|static|switch|throw|try|use|var|while|yield)\b/iy],
        ['cn', /\b(?:true|false|null|NULL|TRUE|FALSE)\b|\b\d+\b/y],
        ['fn', /\b[A-Za-z_]\w*(?=\s*\()/y],
        ['pu', /::|->|=>|[-+*/%<>!&|^~?:.=;,.()[\]{}]/y],
      ],
      rb: [
        ['cm', /#[^\n]*/y],
        ['st', /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/y],
        ['kw', /\b(?:alias|and|begin|break|case|class|def|defined|do|else|elsif|end|ensure|false|for|if|in|module|next|nil|not|or|redo|rescue|retry|return|self|super|then|true|undef|unless|until|when|while|yield)\b/y],
        ['cn', /:[A-Za-z_]\w*|\b(?:true|false|nil)\b|\b\d+\b/y],
        ['pa', /@[A-Za-z_]\w*|\$[A-Za-z_]\w*/y],
        ['fn', /\b[A-Za-z_]\w*[?!]?(?=\s*\()/y],
        ['pu', /[=;,.()[\]{}|&<>+\-*/%!?:]/y],
      ],
      lua: [
        ['cm', /--[^\n]*/y],
        ['st', /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\[\[[\s\S]*?\]\]/y],
        ['kw', /\b(?:and|break|do|else|elseif|end|false|for|function|goto|if|in|local|nil|not|or|repeat|return|then|true|until|while)\b/y],
        ['cn', /\b\d+(?:\.\d+)?\b/y],
        ['fn', /\b[A-Za-z_]\w*(?=\s*\()/y],
        ['pu', /[-+*/%<>!&|^~:=;,.()[\]{}]/y],
      ],
      gql: [
        ['cm', /#[^\n]*/y],
        ['st', /"(?:\\.|[^"\\])*"/y],
        ['kw', /\b(?:query|mutation|subscription|fragment|on|input|type|interface|union|enum|scalar|schema|directive|implements|extends|repeatable)\b/y],
        ['cn', /\b(?:true|false|null)\b|\b\d+\b/y],
        ['fn', /\b[A-Za-z_]\w*(?=\s*\()/y],
        ['pu', /[!:$@=,()[\]{}|&]/y],
      ],
      tex: [
        ['cm', /%[^\n]*/y],
        ['kw', /\\[A-Za-z@]+|\\[{}&_#$%]/y],
        ['cn', /\b\d+(?:\.\d+)?\b/y],
        ['pu', /[{}[\]$&_^~]/y],
      ],
      text: [],
    }
    const PV_LANG = {
      // 缩写（文件扩展名）
      js: 'js', jsx: 'js', ts: 'js', tsx: 'js', mjs: 'js', cjs: 'js',
      py: 'py', json: 'json', jsonl: 'json',
      css: 'css', scss: 'css', less: 'css', styl: 'css',
      html: 'markup', htm: 'markup', xml: 'markup', svg: 'markup', vue: 'markup', svelte: 'markup', astro: 'markup',
      sh: 'sh', bash: 'sh', zsh: 'sh', fish: 'sh', bat: 'sh', cmd: 'sh', dockerfile: 'sh', makefile: 'sh',
      sql: 'sql',
      yaml: 'yaml', yml: 'yaml', toml: 'yaml', ini: 'yaml', conf: 'yaml', cfg: 'yaml', env: 'yaml',
      properties: 'yaml', gitignore: 'yaml', editorconfig: 'yaml', lock: 'yaml',
      go: 'clike', rs: 'clike', c: 'clike', h: 'clike', hpp: 'clike', cpp: 'clike', cc: 'clike',
      cs: 'clike', java: 'clike', kt: 'clike', kts: 'clike', swift: 'clike', lua: 'lua',
      dart: 'clike', scala: 'clike', gradle: 'clike', proto: 'clike',
      php: 'php', rb: 'rb', pl: 'text', r: 'text',
      graphql: 'gql', tex: 'tex',
      // Markdown 围栏里的完整名 / 常见别名——```javascript 和 ```python 不认就白瞎了
      javascript: 'js', typescript: 'js', ecmascript: 'js', node: 'js', nodejs: 'js',
      python: 'py', python3: 'py', py3: 'py',
      json5: 'json', jsonc: 'json',
      shell: 'sh', console: 'sh', terminal: 'sh', powershell: 'sh',
      shellscript: 'sh', 'c++': 'clike', cpp2: 'clike', golang: 'clike', rust: 'clike',
      csharp: 'clike', 'c#': 'clike', kotlin: 'clike', objectivec: 'clike',
      ruby: 'rb', perl: 'text', latex: 'tex',
      text: 'text', txt: 'text', plaintext: 'text', plain: 'text', md: 'text', markdown: 'text',
      gql: 'gql', docker: 'sh', make: 'sh',
    }

    /**
     * Scan one line into shiki-compatible semantic spans.
     * `state.block` carries an unterminated /* across lines; sticky regexes
     * guarantee a token starts exactly where the previous one ended.
     */
    function pvTokens(line, rules, state) {
      const out = []
      let plain = '', i = 0
      const flush = () => { if (plain) { out.push(plain); plain = '' } }
      let seq = 0
      const put = (cls, text) => {
        flush()
        // 数组子节点要有稳定 key，否则 React 会在控制台刷警告。
        out.push(h('span', { key: 't' + seq++, className: 'aw-pv-tk aw-pv-tk-' + cls }, text))
      }
      while (i < line.length) {
        if (state.block) {
          const cut = line.indexOf(state.block, i)
          if (cut < 0) { put('cm', line.slice(i)); return out }
          put('cm', line.slice(i, cut + state.block.length))
          i = cut + state.block.length
          state.block = null
          continue
        }
        let rule = null, match = null
        for (let r = 0; r < rules.length; r++) {
          const item = rules[r]
          item[1].lastIndex = i
          const m = item[1].exec(line)
          if (m && m.index === i && m[0]) { rule = item; match = m; break }
        }
        if (!rule) { plain += line[i]; i += 1; continue }
        if (rule[2]) {
          const cut = line.indexOf(rule[2], i + match[0].length)
          if (cut < 0) { put('cm', line.slice(i)); state.block = rule[2]; return out }
          const whole = line.slice(i, cut + rule[2].length)
          put(rule[0], whole)
          i = cut + rule[2].length
          continue
        }
        put(rule[0], match[0])
        i += match[0].length
      }
      flush()
      return out
    }

    /** Highlight every line; one wrapper per line keeps the gutter aligned. */
    function pvHighlight(lines, lang) {
      const key = String(lang || '').toLowerCase()
      const rules = PV_HL_RULES[PV_LANG[key] || 'text'] || PV_HL_RULES.text
      if (!rules.length) return lines.join('\n')
      const state = { block: null }
      const out = []
      for (let i = 0; i < lines.length; i++) {
        if (i) out.push('\n')
        out.push(h('span', { key: i, className: 'aw-pv-line' }, pvTokens(lines[i], rules, state)))
      }
      return out
    }
    /* --- pv highlight end --- */

    /** Numbered source view; the gutter keeps its own column while the code scrolls. */
    function pvCode(lines, lang) {
      return h('div', { className: 'aw-pv-code' }, [
        h('div', { key: 'g', className: 'aw-pv-gutter', 'aria-hidden': 'true' },
          lines.map((_, i) => h('span', { key: i }, String(i + 1)))),
        h('pre', { key: 's', className: 'aw-pv-src' }, h('code', null, pvHighlight(lines, lang))),
      ])
    }

    /**
     * 居中文件预览层。
     *
     * 数据只用 `remote:workspaceFiles`（旧宿主 `remote.workspaceFiles`）：它按会话解析工作区、由 Host 鉴权，
     * 和原生预览走同一个端点，插件不碰文件系统也不拼绝对路径。
     *
     * @param props.sessionId - 地址里那个会话，决定工作区根。
     * @param props.path - 地址里的路径（绝对或相对工作区）。
     * @param props.address - 原始 `dsh-resource://` 地址，交给「在原生界面打开」。
     * @param props.onClose - 关闭。
     * @param props.onOpenNative - 退回原生界面。
     */
    function FilePreview({ sessionId, path, address, line, onClose, onOpenNative }) {
      const { base, ext } = pvParts(path)
      const kind = PV_IMAGE.has(ext) ? 'image'
        : PV_PDF.has(ext) ? 'pdf'
          : PV_HTML.has(ext) ? 'html'
            : PV_MD.has(ext) ? 'md'
              : PV_CODE.has(ext) ? 'code'
                : 'text'
      const [phase, setPhase] = React.useState('loading')
      const [message, setMessage] = React.useState('')
      const [lines, setLines] = React.useState([])
      const [meta, setMeta] = React.useState(null)
      const [eof, setEof] = React.useState(true)
      const [busy, setBusy] = React.useState(false)
      const [url, setUrl] = React.useState('')
      const [html, setHtml] = React.useState('')
      const [tip, setTip] = React.useState('')
      const [revealing, setRevealing] = React.useState(false)
      const [canReveal, setCanReveal] = React.useState(true)
      const nextRef = React.useRef(1)
      const countRef = React.useRef(0)
      const aliveRef = React.useRef(true)
      const maskRef = React.useRef(null)
      const bodyRef = React.useRef(null)
      const tipTimer = React.useRef(0)

      // 读：文本分页追加；图片 / PDF / HTML 读整份字节后交给浏览器。
      React.useEffect(() => {
        aliveRef.current = true
        const controller = new AbortController()
        const fail = cause => {
          if (!aliveRef.current) return
          const raw = cause && (cause.message || cause.code)
          // 宿主的拒绝理由（非 UTF-8、超过上限）对人没有意义，换成人话；
          // 原文留在小字里，免得排查时又得去翻日志。
          const text = typeof raw === 'string' ? raw : ''
          const friendly = /not UTF-8 text|not-text|binary/i.test(text) ? T.pvBinary
            : /too-large|exceeds the .*cap|too large/i.test(text) ? T.pvTooBig
              : /no entry|not found|ENOENT|absent|missing/i.test(text) ? T.pvMissing
                : ''
          setPhase('error')
          setMessage(friendly ? `${friendly}\n${text}` : (text || T.pvFailed))
        }
        const run = async () => {
          const files = await filesFace(1)
          if (!aliveRef.current) return
          if (!files || typeof files.read !== 'function') {
            fail(new Error(T.pvNoHost))
            return
          }

          if (kind === 'image' || kind === 'pdf' || kind === 'html') {
            if (typeof files.readBytes !== 'function') { fail(new Error(T.pvNoHost)); return }
            files.readBytes(sessionId, path, {}, controller.signal).then(result => {
              if (!aliveRef.current) return
              if (!result || result.ok !== true) { fail(result && result.error); return }
              const value = result.value
              setMeta(value)
              if (kind === 'html') {
                // srcdoc 而不是 blob：先自己解码，才能同时伺候 UTF-8 和 GBK；
                // 外链资源拿不到相对路径，但正文与样式是准的。
                setHtml(pvDecode(value.data))
              } else {
                const mime = kind === 'pdf' ? 'application/pdf' : (PV_MIME[ext] || 'application/octet-stream')
                setUrl(URL.createObjectURL(new Blob([value.data], { type: mime })))
              }
              setPhase('ready')
            }, fail)
            return
          }

          const load = () => {
            if (!aliveRef.current) return
            setBusy(true)
            files.read(sessionId, path, { offset: nextRef.current }, controller.signal).then(result => {
              if (!aliveRef.current) return
              setBusy(false)
              if (!result || result.ok !== true) {
                if (countRef.current === 0) { fail(result && result.error); return }
                setPhase('ready')
                return
              }
              const value = result.value
              const chunk = value.lines > 0 ? value.text.split('\n').map(line => line.replace(/\r$/, '')) : []
              nextRef.current = value.offset + value.lines
              countRef.current += chunk.length
              setLines(prev => prev.concat(chunk))
              setMeta(prev => prev || value)
              setEof(Boolean(value.eof))
              setPhase('ready')
            }, fail)
          }
          load()
        }
        void run()
        return () => {
          aliveRef.current = false
          controller.abort()
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [sessionId, path, kind])

      // Markdown 解析只在行变化时做一次：翻页会更新 lines，每次渲染重解析太浪费。
      const mdNodes = React.useMemo(
        () => (kind === 'md' ? pvMarkdown(lines, { sessionId, filePath: path }) : null),
        [kind, lines, sessionId, path],
      )
      // 同理：提示条出现 / 按钮 disabled 变化不该把整份代码重新 token 一遍。
      // 纯文本也走带行号的 pvCode：行锚点要滚到目标行，就得有可定位的 gutter。
      const codeBody = React.useMemo(
        () => ((kind === 'code' || kind === 'text')
          ? h('div', { key: kind === 'code' ? 'c' : 't', ref: bodyRef, className: 'aw-pv-body' },
            pvCode(lines, kind === 'code' ? ext : 'text'))
          : null),
        [kind, lines, ext],
      )
      // 文件链接可能带 :12 / #L12 行锚点。拿到行号就滚过去；分页加载后
      // 再跑一次，目标还没读到时不假装成功。
      React.useEffect(() => {
        const n = Number(line)
        const box = bodyRef.current
        if (!Number.isInteger(n) || n < 1 || !box) return
        const marks = box.querySelectorAll('.aw-pv-gutter > span')
        const target = marks[n - 1]
        if (!target) return
        box.scrollTop = Math.max(0, target.offsetTop - box.clientHeight / 2 + target.offsetHeight)
      }, [line, phase, lines.length, kind])

      // blob 由本组件拥有：关闭或重新载入时释放，别把内存留给 GC。
      React.useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

      // Esc 关闭；监听放在捕获阶段，先于面板里的其它快捷键。
      React.useEffect(() => {
        const onKey = ev => {
          if (ev.key !== 'Escape') return
          ev.stopPropagation()
          onClose()
        }
        document.addEventListener('keydown', onKey, true)
        return () => document.removeEventListener('keydown', onKey, true)
      }, [onClose])

      // 打开后把焦点收进弹层，关闭时还给原处。
      React.useEffect(() => {
        const back = document.activeElement
        const node = maskRef.current
        if (node && typeof node.focus === 'function') node.focus({ preventScroll: true })
        return () => {
          if (back && typeof back.focus === 'function') { try { back.focus({ preventScroll: true }) } catch { /* gone */ } }
        }
      }, [])

      const more = async () => {
        if (busy || eof) return
        setBusy(true)
        const files = filesFace()
        if (!files || typeof files.read !== 'function') { setBusy(false); return }
        files.read(sessionId, path, { offset: nextRef.current }).then(result => {
          if (!aliveRef.current) return
          setBusy(false)
          if (!result || result.ok !== true) return
          const value = result.value
          const chunk = value.lines > 0 ? value.text.split('\n').map(line => line.replace(/\r$/, '')) : []
          nextRef.current = value.offset + value.lines
          countRef.current += chunk.length
          setLines(prev => prev.concat(chunk))
          setEof(Boolean(value.eof))
        }, () => setBusy(false))
      }

      // 「打开所在文件夹」：宿主桌面端才有；失败给一句人话，不静默。
      const flash = text => {
        setTip(text)
        if (tipTimer.current) clearTimeout(tipTimer.current)
        tipTimer.current = setTimeout(() => setTip(''), 2600)
      }
      const reveal = async () => {
        if (revealing) return
        // 面板可能比 remote carrier 先挂载：不等待会把"还没准备好"误报成
        // "宿主不支持"。这里和 canOpen 的检测用同一份等待。
        const face = await revealFace(1)
        if (!face) { flash(T.pvRevealNoHost); return }
        setRevealing(true)
        try {
          // read/readBytes 的结果带绝对路径；地址里的 path 可能是相对工作区的。
          const target = (meta && meta.absolutePath) || path
          const result = await face.open({ path: target, action: 'reveal' })
          if (aliveRef.current) flash(result && result.ok === true ? T.pvRevealed : T.pvRevealFailed)
        } catch {
          if (aliveRef.current) flash(T.pvRevealFailed)
        }
        if (aliveRef.current) setRevealing(false)
      }
      React.useEffect(() => () => { if (tipTimer.current) clearTimeout(tipTimer.current) }, [])

      // 网页端 / 精简宿主没有桌面「在文件夹中显示」能力：检测后收掉按钮。
      // 初值乐观为 true —— 检测失败或远端慢时仍保留按钮，点下去有人话提示。
      React.useEffect(() => {
        let alive = true
        void (async () => {
          const face = await revealFace(1)
          if (!alive || !face || typeof face.canOpen !== 'function') return
          try {
            const res = await face.canOpen()
            const supported = res && typeof res === 'object' && typeof res.ok === 'boolean'
              ? (res.ok === true && res.value !== false)
              : Boolean(res)
            if (alive) setCanReveal(supported)
          } catch { /* 检测失败：保持乐观显示 */ }
        })()
        return () => { alive = false }
      }, [])

      let body
      if (phase === 'error') {
        body = h('div', { key: 'e', className: 'aw-pv-empty' }, [
          h('div', { key: 'm', className: 'aw-pv-empty-t' }, T.pvFailed),
          h('div', { key: 'd', className: 'aw-pv-empty-d' }, message),
          h('div', { key: 'a', className: 'aw-pv-empty-a' }, T.pvFailedHint),
        ])
      } else if (phase === 'loading') {
        body = h('div', { key: 'l', className: 'aw-pv-empty' }, h('div', { key: 'm', className: 'aw-pv-empty-t' }, T.pvLoading))
      } else if (kind === 'image') {
        body = h('div', { key: 'i', className: 'aw-pv-pic' }, h('img', { src: url, alt: base, className: 'aw-pv-img' }))
      } else if (kind === 'pdf') {
        body = h('iframe', { key: 'f', className: 'aw-pv-frame', src: url, title: base })
      } else if (kind === 'html') {
        // 不给 allow-scripts：预览是只读的，页面脚本没有理由运行。
        body = h('iframe', { key: 'f', className: 'aw-pv-frame', srcDoc: html, title: base, sandbox: '' })
      } else if (kind === 'md') {
        body = h('div', { key: 'm', ref: bodyRef, className: 'aw-pv-body' },
          h('div', { className: 'aw-pv-doc' }, mdNodes || []))
      } else if (kind === 'code' || kind === 'text') {
        body = codeBody
      } else {
        body = h('div', { key: 't', ref: bodyRef, className: 'aw-pv-body' },
          h('pre', { className: 'aw-pv-src aw-pv-plain' }, h('code', null, lines.join('\n'))))
      }

      const info = [
        meta && pvSize(meta.bytes),
        lines.length ? `${lines.length}${T.pvLines}` : '',
        kind === 'text' || kind === 'code' || kind === 'md' ? (eof ? '' : T.pvPartial) : '',
      ].filter(Boolean).join(' · ')

      return h('div', {
        key: 'pv',
        ref: maskRef,
        className: 'aw-prev-mask',
        tabIndex: -1,
        onClick: onClose,
      }, h('div', {
        className: 'aw-prev',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': base || path,
        onClick: ev => ev.stopPropagation(),
      }, [
        h('div', { key: 'h', className: 'aw-prev-h' }, [
          h('span', { key: 't', className: 'aw-prev-t', title: path }, base || path),
          h('span', { key: 'm', className: 'aw-prev-meta' }, info),
          h('button', {
            key: 'x', className: 'aw-prev-x', type: 'button',
            'aria-label': T.pvClose, title: T.pvClose, onClick: onClose,
          }, '×'),
        ]),
        h('div', { key: 'b', className: 'aw-prev-b' }, body),
        h('div', { key: 'f', className: 'aw-prev-f' }, [
          h('span', { key: 'p', className: 'aw-prev-path', title: path }, path),
          tip ? h('span', { key: 'r', className: 'aw-prev-tip', role: 'status' }, tip) : null,
          !eof && (kind === 'code' || kind === 'text' || kind === 'md')
            ? h('button', { key: 'm', className: 'aw-btn ghost', type: 'button', disabled: busy, onClick: more },
              busy ? T.pvLoading : T.pvMore)
            : null,
          canReveal ? h('button', {
            key: 'd', className: 'aw-btn ghost', type: 'button',
            disabled: revealing, onClick: reveal, title: T.pvReveal,
          }, revealing ? T.pvRevealing : T.pvReveal) : null,
          h('button', {
            key: 'n', className: 'aw-btn ghost', type: 'button',
            onClick: () => onOpenNative(sessionId, address),
          }, T.openNative),
          h('button', { key: 'c', className: 'aw-btn ghost', type: 'button', onClick: onClose }, T.pvClose),
        ].filter(Boolean)),
      ]))
    }

    /**
     * 会话里的网址预览层。
     *
     * 原生右栏只在 activePanelId === null 时挂载（宿主 RightbarRoot 的
     * visible 条件），插件面板激活时框架主动 show(undefined)。所以
     * 「留在插件里」和「立即在原生右栏打开」物理上不能同时成立。
     * 这里先就地预览，切回原生交给底部按钮，由用户决定，不擅自换面板。
     */
    function LinkPreview({ url, sessionId, onClose, onOpenNative }) {
      const maskRef = React.useRef(null)
      const [openFailed, setOpenFailed] = React.useState(false)

      React.useEffect(() => {
        const onKey = ev => {
          if (ev.key !== 'Escape') return
          ev.stopPropagation()
          onClose()
        }
        document.addEventListener('keydown', onKey, true)
        return () => document.removeEventListener('keydown', onKey, true)
      }, [onClose])

      React.useEffect(() => {
        const back = document.activeElement
        const node = maskRef.current
        if (node && typeof node.focus === 'function') node.focus({ preventScroll: true })
        return () => {
          if (back && typeof back.focus === 'function') {
            try { back.focus({ preventScroll: true }) } catch { /* gone */ }
          }
        }
      }, [])

      const external = () => {
        try { window.open(url, '_blank', 'noopener,noreferrer') }
        catch { setOpenFailed(true) }
      }

      return h('div', {
        key: 'lp', ref: maskRef, className: 'aw-prev-mask', tabIndex: -1,
        onClick: onClose,
      }, h('div', {
        className: 'aw-prev', role: 'dialog', 'aria-modal': 'true',
        'aria-label': T.linkPreview, onClick: ev => ev.stopPropagation(),
      }, [
        h('div', { key: 'h', className: 'aw-prev-h' }, [
          h('span', { key: 't', className: 'aw-prev-t', title: url }, url),
          h('button', {
            key: 'x', className: 'aw-prev-x', type: 'button',
            'aria-label': T.pvClose, title: T.pvClose, onClick: onClose,
          }, '×'),
        ]),
        h('div', { key: 'b', className: 'aw-prev-b' },
          h('iframe', {
            key: 'f', className: 'aw-pv-frame', src: url, title: url,
            referrerPolicy: 'no-referrer',
            // 允许脚本，但绝不给 allow-same-origin：插件和宿主同域，
            // 一旦 iframe 拿到同源 + 脚本，就能越过沙箱碰 ctx / localStorage。
            // 代价是部分站点登录态失效，用户可用底部按钮去原生或浏览器。
            sandbox: 'allow-scripts allow-forms allow-downloads',
          })),
        h('div', { key: 'f2', className: 'aw-prev-f' }, [
          h('span', { key: 'p', className: 'aw-prev-path', title: url }, T.linkPreviewHint),
          openFailed ? h('span', { key: 'e', className: 'aw-prev-tip' }, T.linkOpenFailed) : null,
          h('button', {
            key: 'o', className: 'aw-btn ghost', type: 'button', onClick: external,
          }, T.linkPreviewExternal),
          sessionId ? h('button', {
            key: 'n', className: 'aw-btn ghost', type: 'button', onClick: onOpenNative,
          }, T.openNative) : null,
          h('button', {
            key: 'c', className: 'aw-btn ghost', type: 'button', onClick: onClose,
          }, T.pvClose),
        ].filter(Boolean)),
      ]))
    }

    /* ══════════════════ 新手引导 ══════════════════ */

    /** 每一步高亮一个控件；文案在 T 里，英文界面自动切换。 */
    const TOUR_STEPS = [
      { sel: '.aw-seg', title: 'tour1T', body: 'tour1B' },
      { sel: '.aw-rail', title: 'tour2T', body: 'tour2B' },
      { sel: '.aw-toolbar', title: 'tour3T', body: 'tour3B' },
      { sel: '.aw-stat', title: 'tour4T', body: 'tour4B' },
      { sel: '.aw-handoff', title: 'tour5T', body: 'tour5B' },
      { sel: '.aw-more', title: 'tour6T', body: 'tour6B' },
    ]

    /**
     * 遮罩式引导：挖一个洞高亮目标，旁边一张卡讲解，逐步推进。
     *
     * 三条硬约束（都是容易出 bug 的地方）：
     * 1. 遮罩挡住背景点击，避免误触；点遮罩本身**不关闭**，只能显式「跳过 / 完成」。
     * 2. 目标元素不存在或不可见时自动跳过该步；一步都没有时直接不渲染。
     * 3. 尺寸/位置每 400ms 与 resize 时重算，面板缩放、侧栏折叠都不会错位。
     */
    function Tour({ rootRef, onClose }) {
      const [idx, setIdx] = React.useState(0)
      const [geom, setGeom] = React.useState(null)
      // 不能在 render 阶段查 DOM：这一刻新树还没提交，什么都查不到。
      const [steps, setSteps] = React.useState([])
      React.useLayoutEffect(() => {
        setSteps(TOUR_STEPS.filter(step => {
          const node = document.querySelector(step.sel)
          if (!node) return false
          const r = node.getBoundingClientRect()
          return r.width > 2 && r.height > 2
        }))
      }, [])
      const safeIdx = Math.min(idx, Math.max(0, steps.length - 1))
      const step = steps[safeIdx]

      React.useLayoutEffect(() => {
        if (!step) return undefined
        const measure = () => {
          const root = rootRef.current
          const node = document.querySelector(step.sel)
          if (!root || !node) { setGeom(null); return }
          const rr = root.getBoundingClientRect()
          const r = node.getBoundingClientRect()
          // 目标被容器查询隐藏时不要留下旧的高亮框：清掉，卡片回到左上角
          if (r.width < 2 || r.height < 2) { setGeom(null); return }
          const pad = 6
          const cardW = 312
          const cardH = 200
          let x = r.x - rr.x + r.width / 2 - cardW / 2
          let y
          if (r.height > rr.height * 0.45) {
            // 高目标（整列会话列表）：卡片放右边，别盖住要讲的东西
            x = r.right - rr.left + 14
            y = r.top - rr.top + 8
          } else if (r.bottom + 14 + cardH <= rr.bottom) {
            y = r.bottom - rr.top + 14
          } else {
            y = r.top - rr.top - cardH - 14
          }
          // 顶栏里的目标：卡片推到会话列表右侧，别压住要讲的那一列
          const rail = document.querySelector('.aw-rail')
          if (rail && r.top - rr.top < 64) {
            x = Math.max(x, rail.getBoundingClientRect().right - rr.left + 12)
          }
          x = Math.max(12, Math.min(x, rr.width - cardW - 12))
          y = Math.max(12, Math.min(y, rr.height - cardH - 12))
          setGeom({
            hole: {
              left: r.left - rr.left - pad, top: r.top - rr.top - pad,
              width: r.width + pad * 2, height: r.height + pad * 2,
            },
            card: { left: x, top: y },
          })
        }
        measure()
        const timer = setInterval(measure, 400)
        window.addEventListener('resize', measure)
        return () => { clearInterval(timer); window.removeEventListener('resize', measure) }
      }, [step, rootRef])

      React.useEffect(() => {
        const onKey = ev => {
          if (ev.key === 'Escape') { onClose(); return }
          if (ev.key === 'ArrowRight' || ev.key === 'Enter') {
            ev.preventDefault()
            if (safeIdx >= steps.length - 1) onClose()
            else setIdx(safeIdx + 1)
          } else if (ev.key === 'ArrowLeft') {
            ev.preventDefault()
            setIdx(Math.max(0, safeIdx - 1))
          }
        }
        window.addEventListener('keydown', onKey, true)
        return () => window.removeEventListener('keydown', onKey, true)
      }, [safeIdx, steps.length, onClose])

      if (!steps.length) return null
      const cardStyle = geom ? geom.card : { left: 18, top: 18 }
      return h('div', { className: 'aw-tour' }, [
        geom ? h('div', { key: 'h', className: 'aw-tour-hole', style: geom.hole }) : null,
        h('div', {
          key: 'c',
          className: 'aw-tour-card',
          style: cardStyle,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': T.guideTitle,
        }, [
          h('div', { key: 'hd', className: 'aw-tour-h' }, [
            h('span', { key: 't' }, T[step.title] ?? ''),
            h('span', { key: 'n', className: 'aw-tour-n' }, `${safeIdx + 1} / ${steps.length}`),
          ]),
          h('div', { key: 'b', className: 'aw-tour-b' }, T[step.body] ?? ''),
          h('div', { key: 'f', className: 'aw-tour-f' }, [
            h('button', {
              key: 's', className: 'aw-btn ghost', type: 'button', onClick: onClose,
            }, T.tourSkip),
            safeIdx > 0 ? h('button', {
              key: 'p', className: 'aw-btn ghost', type: 'button',
              onClick: () => setIdx(Math.max(0, safeIdx - 1)),
            }, T.tourBack) : null,
            h('button', {
              key: 'n', className: 'aw-btn primary', type: 'button',
              onClick: () => {
                if (safeIdx >= steps.length - 1) onClose()
                else setIdx(safeIdx + 1)
              },
            }, safeIdx >= steps.length - 1 ? T.tourDone : T.tourNext),
          ].filter(Boolean)),
        ]),
      ])
    }

    function Workbench(kit) {
      // The shell themes itself by swapping CSS variables, not by a class we can
      // read. Sampling the background colour is the one signal that works for
      // every skin, and the observer catches a live theme switch.
      const [theme, setTheme] = React.useState('dark')
      React.useEffect(() => {
        /** @returns `[r, g, b]` from `#rrggbb` or `rgb()`/`rgba()`, else null. */
        const parseColor = raw => {
          const text = String(raw ?? '').trim()
          const hex = /^#([0-9a-f]{6})$/i.exec(text)
          if (hex) {
            const n = parseInt(hex[1], 16)
            return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
          }
          const m = /(\d{1,3})\D+(\d{1,3})\D+(\d{1,3})/.exec(text)
          return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
        }
        const read = () => {
          const rootStyle = getComputedStyle(document.documentElement)
          const bodyStyle = getComputedStyle(document.body)
          // The token may live on :root or on the app shell, and a third-party
          // skin may only paint the body background — try all three.
          const rgb = parseColor(rootStyle.getPropertyValue('--dsw-alias-bg-base'))
            ?? parseColor(bodyStyle.getPropertyValue('--dsw-alias-bg-base'))
            ?? parseColor(bodyStyle.backgroundColor)
          if (!rgb) return
          const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255
          setTheme(lum > 0.55 ? 'light' : 'dark')
        }
        read()
        const observer = new MutationObserver(read)
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
        return () => observer.disconnect()
      }, [])

      const [data, setData] = React.useState(null)
      // 三个底部模块（构成/概览/详情）的列宽比例，可拖拽分隔条调整
      const [botCols, setBotCols] = usePersisted('aw.botCols', [1, 1.25, 1.15],
        v => Array.isArray(v) && v.length === 3 && v.every(x => typeof x === 'number' && x >= 0.12 && x <= 6))
      const botDrag = React.useRef(null)
      const botHandleDown = (i) => (ev) => {
        const total = (ev.currentTarget.parentElement?.getBoundingClientRect().width) || 1
        botDrag.current = { i, startX: ev.clientX, cols: [...botCols], total }
        ev.currentTarget.setPointerCapture(ev.pointerId)
        ev.preventDefault()
      }
      const botHandleMove = (ev) => {
        const d = botDrag.current
        if (!d) return
        const dx = (ev.clientX - d.startX) / d.total
        const min = 0.15
        const a = Math.max(min, d.cols[d.i] + dx)
        const b = Math.max(min, d.cols[d.i + 1] - dx)
        if (a <= min || b <= min) return
        const next = [...d.cols]
        next[d.i] = a
        next[d.i + 1] = b
        setBotCols(next)
      }
      const botHandleUp = () => { botDrag.current = null }
      const [error, setError] = React.useState(null)
      // View, selection and filter are persisted: leaving the panel and coming
      // back must not restart the workbench at its first screen.
      const [view, setView] = usePersisted('aw.view', 'workspace', isView)
      const [selected, setSelected] = usePersisted('aw.selected', null, isSelected)
      const [demo, setDemo] = React.useState(false)
      // 版本提示 / Star / 更多菜单 / 预算 / 新手引导
      const [ver, setVer] = React.useState(VER)
      const [moreOpen, setMoreOpen] = React.useState(false)
      // 「更多」弹窗的锚点：点面板内其它地方、点宿主空白、按 Esc 都关掉，
      // 不能只能再点一次按钮才消失。
      const moreRef = React.useRef(null)
      React.useEffect(() => {
        if (!moreOpen) return undefined
        const onDown = event => {
          if (moreRef.current && moreRef.current.contains(event.target)) return
          setMoreOpen(false)
        }
        const onKey = event => { if (event.key === 'Escape') setMoreOpen(false) }
        document.addEventListener('mousedown', onDown, true)
        document.addEventListener('keydown', onKey)
        return () => {
          document.removeEventListener('mousedown', onDown, true)
          document.removeEventListener('keydown', onKey)
        }
      }, [moreOpen])
      const [diagText, setDiagText] = React.useState(null)
      const [budget, setBudget] = React.useState(() => {
        try { const v = Number(localStorage.getItem('aw.budget')); return Number.isFinite(v) && v > 0 ? v : 0 } catch { return 0 }
      })
      // 引导以整个面板为坐标系，遮罩只覆盖插件区域，不挡宿主侧栏
      const rootRef = React.useRef(null)
      const [preview, setPreview] = React.useState(null)
      const [linkPreview, setLinkPreview] = React.useState(null)
      // 峰谷切换按分钟计；30 秒一跳足够，不必跟面板的 15 秒轮询同频。
      const [tariffNow, setTariffNow] = React.useState(() => Date.now())
      React.useEffect(() => {
        const timer = setInterval(() => setTariffNow(Date.now()), 30000)
        return () => clearInterval(timer)
      }, [])
      const [tourOpen, setTourOpen] = React.useState(() => {
        try { return localStorage.getItem('aw.guideSeen') !== '1' } catch { return true }
      })
      const closeTour = React.useCallback(() => {
        setTourOpen(false)
        try { localStorage.setItem('aw.guideSeen', '1') } catch { /* private mode */ }
      }, [])
      React.useEffect(() => {
        let alive = true
        const check = async () => {
          try {
            const res = await fetch(`${API}/version`, { cache: 'no-store' })
            if (!res.ok) return
            const info = await res.json()
            if (!alive) return
            Object.assign(VER, info)
            setVer({ ...VER })
          } catch { /* offline: keep quiet */ }
        }
        check()
        // 打开面板时查一次，此后每 6 小时一次（宿主侧还有 6h 缓存）
        const timer = setInterval(check, 6 * 3600e3)
        return () => { alive = false; clearInterval(timer) }
      }, [])

      const saveBudget = value => {
        const n = Number(value)
        const safe = Number.isFinite(n) && n > 0 ? n : 0
        setBudget(safe)
        try { localStorage.setItem('aw.budget', String(safe)) } catch { /* private mode */ }
      }
      const [size, setSize] = React.useState({ w: 1000, hgt: 380 })
      const [filter, setFilter] = usePersisted('aw.filter', { project: '__all', query: '' }, isFilter)
      // Panes survive leaving the panel (e.g. "进入" opens the native view, then
      // the user comes back). Without this the whole layout resets to one empty
      // pane, which reads as data loss.
      const [panes, setPanes] = React.useState(() => {
        try {
          const raw = JSON.parse(localStorage.getItem('aw.panes') || '[]')
          if (!Array.isArray(raw)) return EMPTY_PANES
          const kept = []
          for (const v of raw) {
            if (v === null) { kept.push(null); continue }
            if (typeof v !== 'string') continue
            // One session, one pane: a duplicate would retain the same session
            // twice and show the same transcript in two cells.
            if (kept.includes(v)) continue
            kept.push(v)
          }
          return kept.slice(0, MAX_PANES).length ? kept.slice(0, MAX_PANES) : EMPTY_PANES
        } catch { return EMPTY_PANES }
      })

      React.useEffect(() => {
        try { localStorage.setItem('aw.panes', JSON.stringify(panes)) } catch { /* private mode */ }
      }, [panes])

      // 插件里新建、还没有第一条消息的会话。stub 过滤把它们挡在列表外，
      // 下面的修剪 effect 也会清掉不在列表里的窗格 id——这张挂起表豁免两者，
      // 会话真正聊上（turns > 0）或窗格关闭时才移出。
      // 关键：挂起表持久化到 localStorage。面板组件可能被宿主随时卸载重挂
      // （面板切换、窗口休眠、渲染异常恢复），useRef 一丢，窗格 id 还在
      // panes 里、占位保护却没了——窗格直接掉回空态，这正是「新建会话过
      // 几秒自动退出」在部分环境复现、部分环境不复现的原因。
      const pendingRef = React.useRef(null)
      if (pendingRef.current === null) {
        try { pendingRef.current = new Map(JSON.parse(localStorage.getItem('aw.pending') || '[]')) }
        catch { pendingRef.current = new Map() }
        // 挂起表来源留痕：全新挂载（页面刷新/面板重挂）时恢复了几条。
        // 「新建会话几秒后自动退出」的最后一类嫌疑就是重挂载时保护丢失——
        // 有这条就能判定是「写入失败」还是「恢复失败」。
        trace('mount-restore', { pending: pendingRef.current.size })
      }
      // 僵尸计数器：窗格 id 连续两轮既不在 wire 也不在挂起表 → 丢弃。
      const zombieRef = React.useRef(new Map())
      // 实测活动集合：NativePane 在嵌入的工厂输出里看到对话行的会话 id。
      // wire 的 turns/blank 有滞后窗口（回复都渲染出来了 turns 还是 null），
      // 这是相位翻转的权威信号，比 wire 快、且永不误报（空白 hero 页没有
      // 消息行元素）。
      const [liveIds, setLiveIds] = React.useState(() => new Set())
      const onLiveTurn = React.useCallback(id => {
        setLiveIds(prev => {
          if (!id || prev.has(id)) return prev
          const next = new Set(prev)
          next.add(id)
          return next
        })
      }, [])
      const persistPending = () => {
        try { localStorage.setItem('aw.pending', JSON.stringify([...pendingRef.current])) }
        catch { /* private mode */ }
      }

      // 一个入口定夺：会话作用域的 file 地址交给预览层，其余回宿主。
      // 提到组件作用域，openResource 补丁与点击拦截器共用同一份判定。
      const claim = address => {
        try {
          const prefix = 'dsh-resource://file/'
          if (typeof address !== 'string' || !address.startsWith(prefix)) return null
          const parts = address.slice(prefix.length).split('/')
          // `absolute/…` 没有会话就没有工作区可读，交给原生，
          // 别把一个本来能用的功能弄坏。
          if (parts[0] !== 'session' || !parts[1]) return null
          const sessionId = decodeURIComponent(parts[1])
          let path = parts.slice(2).map(decodeURIComponent).join('/')
          // 行锚点以前完全没解析：`:12` / `#L12` 留在路径里，既污染了
          // 扩展名（x.md:12 被当成未知类型），滚动也永远拿不到行号。
          let line = null
          const hash = /#L(\d+)\b/i.exec(path)
          if (hash) { line = Number(hash[1]); path = path.slice(0, hash.index) }
          const colon = /:(\d+)$/.exec(path)
          if (colon && !line) { line = Number(colon[1]); path = path.slice(0, colon.index) }
          return sessionId && path ? { sessionId, path, line } : null
        } catch { return null }
      }
      // 从任意 dsh-resource 地址里取会话号：changes-review / plan /
      // subagentchat 等也带 session/<id>，交回原生时要用。
      const sessionFromAddress = address => {
        try {
          const m = /(?:^|\/)session\/([^/?#]+)/.exec(String(address || ''))
          return m ? decodeURIComponent(m[1]) : null
        } catch { return null }
      }
      // 用 ref 装最新的路由，避免点击拦截器被每次重渲染反复解绑/重装。
      const routeRef = React.useRef(null)
      // 记住点击发生在哪一格，供链接预览的「在原生界面打开」使用。
      const linkSessionRef = React.useRef(null)
      routeRef.current = (address, options, hintSession) => {
        const hit = claim(address)
        if (hit) { setPreview({ ...hit, address, line: options?.params?.line || hit.line }); return }
        const sid = sessionFromAddress(address) || hintSession || (panes || []).find(Boolean)
        // 非文件资源只能由原生右栏渲染。不再自动切面板——切换是用户
        // 明确的动作，给一个按钮让他自己决定。
        if (sid) {
          setNotice({
            text: T.linkNativeAsk,
            action: { label: T.openNative, run: () => openNativeResource(sid, address) },
          })
          return
        }
        setNotice(T.linkUnsupported)
      }

      /**
       * 原生右栏在插件面板激活时拿不到「屏幕会话」，文件链接会抛
       * `no session surface is mounted`。这里在服务层截住这次调用：
       * 会话文件交给预览层，其它 dsh-resource 交回原生会话，
       * 真正不认识的地址才原样放行。
       *
       * openTab 走的是同一个 require()，所以 HTTP(S) 链接默认在侧栏浏览器
       * 打开时也会抛同样的错——一并兜到外部浏览器。
       *
       * 面板可能在宿主启动早期就挂载，那时 `sidebarRight` 还没注册，
       * 所以服务没出现时每 400ms 重试，直到装上为止。
       */
      React.useEffect(() => {
        let disposed = false
        let service = null
        let original = null
        let patched = null
        let originalIn = null
        let patchedIn = null
        let originalTab = null
        let patchedTab = null
        let timer = null
        const resolve = () => {
          try {
            const root = (typeof window !== 'undefined' && window.__SESSION_MATRIX_CTX__) || ctx
            return root && typeof root.get === 'function' ? root.get('sidebarRight') : null
          } catch { return null }
        }
        const install = () => {
          // 卸载后 400ms 的重试仍会跑；没有守卫就会打上再也还原不了的补丁。
          if (disposed) return
          service = resolve()
          if (!service || typeof service.openResource !== 'function') {
            timer = setTimeout(install, 400)
            return
          }
          if (service.openResource === patched) return
          original = service.openResource
          patched = function (address, options) {
            const hit = claim(address)
            if (hit) { setPreview({ ...hit, address, line: options?.params?.line || hit.line }); return undefined }
            if (typeof address === 'string' && address.startsWith('dsh-resource://')) {
              routeRef.current(address, options)
              return undefined
            }
            return original.call(this, address, options)
          }
          service.openResource = patched
          // 标签页自己的动作走 openResourceIn；同一个预览层，不漏。
          if (typeof service.openResourceIn === 'function') {
            originalIn = service.openResourceIn
            patchedIn = function (sessionId, address, options) {
              const hit = claim(address)
              if (hit) { setPreview({ ...hit, address, line: options?.params?.line || hit.line, sessionId }); return undefined }
              if (typeof address === 'string' && address.startsWith('dsh-resource://')) {
                routeRef.current(address, options, sessionId)
                return undefined
              }
              return originalIn.call(this, sessionId, address, options)
            }
            service.openResourceIn = patchedIn
          }
          // openTab 和 openResource 共用 require()：插件面板激活时右栏没有
          // 会话表面，原生 onClick 调 openTab('browser') 必然抛错。上一版
          // 在这里自动切回原生会话，用户看到的就是「点个链接插件没了」。
          // 宿主 RightbarRoot 只在 activePanelId === null 时可见，两者无法
          // 兼得；所以不再擅自换面板——网址就地预览，其它标签给一个手动
          // 切原生的按钮，决定权还给用户。
          if (typeof service.openTab === 'function') {
            originalTab = service.openTab
            patchedTab = function (kind, options) {
              try { return originalTab.call(this, kind, options) }
              catch (error) {
                if (!/no session surface/i.test(String(error?.message || error))) throw error
                const url = kind === 'browser' ? options?.params?.url : null
                const sid = options?.params?.sessionId
                  || linkSessionRef.current
                  || (panes || []).find(Boolean)
                if (url) { setLinkPreview({ url, sessionId: sid }); return undefined }
                setNotice({
                  text: T.linkUnsupported,
                  ...(sid ? { action: { label: T.openNative, run: () => openNative(sid) } } : {}),
                })
                return undefined
              }
            }
            service.openTab = patchedTab
          }
        }
        install()
        return () => {
          disposed = true
          if (timer) clearTimeout(timer)
          if (service && patched && service.openResource === patched) service.openResource = original
          if (service && patchedIn && service.openResourceIn === patchedIn) service.openResourceIn = originalIn
          if (service && patchedTab && service.openTab === patchedTab) service.openTab = originalTab
        }
      }, [panes])

      /**
       * 捕获阶段接住两类链接：
       *   - http(s)：原生 onClick 会走 openExternalLink → openTab，而插件
       *     面板里右栏没有会话表面，必然抛错。就地开预览层，不换面板。
       *   - 裸 dsh-resource://：原生 Markdown 渲染器没绑 onClick，浏览器
       *     当未知协议丢掉；这里路由到文件预览或交回原生的提示。
       * 带修饰键的点击保留浏览器原生行为；mailto: 等也一律不插手。
       */
      React.useEffect(() => {
        const root = rootRef.current
        if (!root) return undefined
        const onClick = event => {
          if (event.defaultPrevented || event.button !== 0) return
          const target = event.target
          const anchor = target && target.closest ? target.closest('a[href]') : null
          if (!anchor || !root.contains(anchor)) return
          let href
          try { href = anchor.getAttribute('href') } catch { return }
          if (!href) return
          let protocol
          try { protocol = new URL(href, window.location.href).protocol } catch { return }
          // 插件自己的外链（Star / 仓库等）标了 data-external：交回浏览器，
          // 不要被下面「会话内容链接就地预览」的逻辑接管。
          if (anchor.closest('[data-external]')) return
          const pane = anchor.closest('[data-native]')
          const sid = pane ? pane.getAttribute('data-native') : null
          linkSessionRef.current = sid
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
          if (protocol === 'http:' || protocol === 'https:') {
            event.preventDefault()
            event.stopPropagation()
            setLinkPreview({ url: href, sessionId: sid || (panes || []).find(Boolean) })
            return
          }
          // 宿主自己会过滤这些协议，但我们画的预览层没有那层保护。
          if (protocol === 'javascript:' || protocol === 'data:' || protocol === 'vbscript:') {
            event.preventDefault()
            event.stopPropagation()
            return
          }
          if (protocol !== 'dsh-resource:') return
          event.preventDefault()
          event.stopPropagation()
          routeRef.current(href, {}, sid)
        }
        root.addEventListener('click', onClick, true)
        return () => root.removeEventListener('click', onClick, true)
      }, [])

      const stageRef = React.useRef(null)
      const [tick, setTick] = React.useState(0)
      const [notice, setNotice] = React.useState(null)
      const [handoffOpen, setHandoffOpen] = React.useState(false)
      // Which pane should flash after a handoff copy. `at` makes a repeat copy
      // of the same session restart the animation instead of being ignored.
      const [flash, setFlash] = React.useState(null)
      const [railW, setRailW] = React.useState(() => {
        try {
          const v = Number(localStorage.getItem('aw.railWidth'))
          return v >= 200 && v <= 560 ? v : 288
        } catch { return 288 }
      })
      React.useEffect(() => {
        if (!notice) return undefined
        const t = setTimeout(() => setNotice(null), notice?.action ? 9000 : 5000)
        return () => clearTimeout(t)
      }, [notice])

      const setRail = React.useCallback(w => {
        setRailW(w)
        try { localStorage.setItem('aw.railWidth', String(w)) } catch { /* private mode */ }
      }, [])

      // A manual refresh used to be invisible: the payload is identical, so
      // nothing on screen moved. Track the request itself and spin the icon.
      const [busy, setBusy] = React.useState(false)
      // 当前选中的会话（驾驶舱节点 / 列表选中）——统计要插队读取，别的会话排队无所谓
      const selectedRef = React.useRef(null)
      // 服务端首屏不再等日志解析：`stats.pending > 0` 表示还有会话的压缩次数 /
      // 峰谷分桶没读到。按递增间隔补拉几次（0.5s→1.2s→2.5s→5s→8s），数字通常
      // 在第二、三次就到了；上限 5 次，避免真有会话读不到时空转。
      const statsTriesRef = React.useRef(0)
      const followUpRef = React.useRef(0)
      const loadRef = React.useRef(null)
      React.useEffect(() => () => { if (followUpRef.current) clearTimeout(followUpRef.current) }, [])
      // 选中变化 → 记下 focus 并立刻拉一次（服务端会给它插队读统计）。
      React.useEffect(() => {
        selectedRef.current = selected ?? null
        if (selected) load?.(false)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [selected])
      const load = React.useCallback(async force => {
        const startedAt = Date.now()
        if (force) setBusy(true)
        try {
          const next = await fetchOverview(force, selectedRef.current)
          // The host caches for 45s, so a 15s poll usually returns the very
          // same snapshot. Keeping the previous object skips a re-render of
          // every native pane for a payload that did not change.
          setData(prev => (prev && next?.generatedAt === prev.generatedAt ? prev : next))
          setError(null)
          // 后台统计还在补齐：按递增间隔补拉，别让「已压缩 N 次」等 15 秒轮询。
          const pending = Number(next?.stats?.pending) || 0
          if (pending > 0 && statsTriesRef.current < 5) {
            const delay = [500, 1200, 2500, 5000, 8000][statsTriesRef.current]
            statsTriesRef.current += 1
            if (followUpRef.current) clearTimeout(followUpRef.current)
            followUpRef.current = setTimeout(() => {
              followUpRef.current = 0
              if (!document.hidden) loadRef.current?.(false)
            }, delay)
          } else if (pending === 0) {
            // 统计补齐/不可能再变：撤掉待触发的补拉，别让它在补完之后再打一次
            statsTriesRef.current = 0
            if (followUpRef.current) { clearTimeout(followUpRef.current); followUpRef.current = 0 }
          }
        } catch (e) { setError(e) } finally {
          if (force) {
            // A cached overview can answer in under one frame, which would make
            // the spinner a no-op. Keep it up long enough to be seen.
            const wait = Math.max(0, 420 - (Date.now() - startedAt))
            setTimeout(() => setBusy(false), wait)
          }
        }
      }, [])

      // 补拉定时器要通过 ref 调用 load，避免把 load 塞进自己的依赖
      loadRef.current = load

      React.useEffect(() => { load(false) }, [load])

      // Relative times ("3 分钟前") only need a slow clock; the graph layout
      // must not be rebuilt every couple of seconds.
      React.useEffect(() => {
        const id = setInterval(() => setTick(x => (x + 1) % 100000), 30_000)
        return () => clearInterval(id)
      }, [])

      // The refresh button's tooltip promises a background refresh, so there is
      // one. Paused while the window is hidden: a panel nobody is looking at
      // should not keep waking the host.
      React.useEffect(() => {
        const id = setInterval(() => { if (!document.hidden) load(false) }, 15_000)
        return () => clearInterval(id)
      }, [load])

      React.useEffect(() => {
        if (view !== 'cockpit') return undefined
        const el = stageRef.current
        if (!el) return undefined
        const measure = () => {
          const r = el.getBoundingClientRect()
          if (r.width > 0 && r.height > 0) setSize({ w: r.width, hgt: r.height })
        }
        measure()
        if (typeof ResizeObserver === 'function') {
          const ro = new ResizeObserver(measure)
          ro.observe(el)
          return () => ro.disconnect()
        }
        window.addEventListener('resize', measure)
        return () => window.removeEventListener('resize', measure)
      }, [view])

      // Titles come from the client session store too: the native sidebar shows
      // real names even when the host half is older and still sends a
      // placeholder for every row.
      const display = React.useMemo(() => {
        if (!data) return null
        const titles = clientTitles()
        const factors = data.thresholds ?? DEFAULT_FACTORS
        const base = demo
          ? data.sessions.map(s => {
            if (s.ratio == null) return s
            const r = Math.min(0.995, s.ratio * 3.2 + 0.02)
            return { ...s, ratio: r }
          })
          : data.sessions
        // A session created but never used is a stub, not a conversation — the
        // native sidebar does not list it either. The host filters these too,
        // but the client must not depend on the host half having been reloaded
        // (it is a long-lived module: an old build keeps sending stubs).
        const real = base.filter(s => !(s.blank === true && (s.turns ?? 0) === 0))
        const kept = new Set(real.map(s => s.project))
        // Rebuild the chip counts from the sessions that survived, so a project
        // that only ever held a stub disappears instead of showing "… 1".
        const byProject = new Map()
        for (const s of real) byProject.set(s.project, (byProject.get(s.project) ?? 0) + 1)
        const projects = data.projects
          .filter(p => kept.has(p.title))
          .map(p => ({ ...p, count: byProject.get(p.title) ?? p.count }))
        return {
          ...data,
          projects,
          // Risk is recomputed here, not trusted from the wire: the thresholds
          // are derived per session from its own compaction point, so a host
          // half that still ships flat 70/85 numbers cannot mis-colour a pane.
          sessions: real.map(s => ({
            ...s, title: titleOf(s, titles), risk: riskOf(s, factors),
          })),
        }
      }, [data, demo])

      const sessions = display?.sessions ?? []
      const projects = display?.projects ?? []
      // Threshold *factors*: the absolute percentage is per session, because
      // the compaction point depends on that session's own window and output
      // reservation.
      const th = display?.thresholds ?? DEFAULT_FACTORS
      const pricing = display?.pricing ?? null

      // Open the busiest session on first load, and drop pane ids that no
      // longer exist (deleted or archived session) instead of leaving a pane
      // stuck on "从左侧选择一个会话" that can never be filled.
      React.useEffect(() => {
        if (!sessions.length) return
        const ids = new Set(sessions.map(s => s.id))
        // 挂起转正从严：只有会话真正有了轮次（turns > 0，此后 wire 稳定出现、
        // 修剪自然保留）才移出挂起表。blank 会话可能长期被 stub 过滤挡在列表
        // 外；而 wire 里 blank 标志缺失、turns 投影还没跟上的新会话会短暂出现
        // 在 ids 里——这时提前删除挂起保护，窗格相位掉回 active、被嵌入探测
        // 拆掉，正是「新建会话几秒后自动退出」的根源。挂起条目只增不滥删：
        // 关窗格时删、真聊上了删。
        for (const pid of [...pendingRef.current.keys()]) {
          const row = data?.sessions?.find(s => s.id === pid)
          if (row && row.turns != null && row.turns > 0) {
            trace('pending-promoted', { id: pid, turns: row.turns })
            pendingRef.current.delete(pid)
            persistPending()
          }
        }
        setPanes(prev => {
          // 僵尸清扫（自愈）：挂起保护意外丢失（重挂载、存储写入失败）时，
          // 窗格会卡在「有 id 的空态」永远无法填充。连续两轮既不在 wire 也不
          // 在挂起表的 id 丢弃并留痕——正常的新建空白有挂起保护，不受影响。
          const zc = zombieRef.current
          for (const pid of prev) {
            if (!pid) continue
            if (ids.has(pid) || pendingRef.current.has(pid)) zc.delete(pid)
            else zc.set(pid, (zc.get(pid) ?? 0) + 1)
          }
          const pruned = prev.map(id => {
            if (!id) return null
            if (ids.has(id) || pendingRef.current.has(id)) return id
            if ((zc.get(id) ?? 0) >= 2) {
              trace('zombie-drop', { id: String(id).slice(-8), wireCount: ids.size })
              zc.delete(id)
              return null
            }
            return id // 第一轮出现的僵尸先留着，连续两轮再丢
          })
          const dropped = prev.filter((id, i) => id && pruned[i] === null)
          if (dropped.length) {
            trace('prune-drop', { ids: dropped.map(x => String(x).slice(-8)), wireCount: ids.size })
          }
          // An all-empty row is a legitimate state now: the user walks in,
          // sees the grid, and picks. Auto-filling the busiest session made
          // "four empty cells" unreachable — adding panes always snapped the
          // first one to a session.
          const same = pruned.length === prev.length && pruned.every((v, i) => v === prev[i])
          return same ? prev : pruned
        })
      }, [sessions, setPanes])

      const graph = React.useMemo(
        () => (display ? computeGraph(display, filter, size.w, size.hgt) : null),
        [display, filter, size],
      )

      // A saved filter can name a project that no longer exists (renamed
      // workspace, sessions deleted). Reset instead of showing an empty list
      // with no highlighted chip to click off.
      React.useEffect(() => {
        if (!display || filter.project === '__all') return
        if (projects.some(p => p.title === filter.project)) return
        setFilter(prev => ({ ...prev, project: '__all' }))
      }, [display, projects, filter.project, setFilter])

      const selectedSession = selected ? sessions.find(s => s.id === selected) ?? null : null
      const filtered = React.useMemo(() => {
        const q = filter.query.trim().toLowerCase()
        return sessions.filter(s => (filter.project === '__all' || s.project === filter.project)
          && (!q || `${s.title} ${s.project} ${s.model ?? ''}`.toLowerCase().includes(q)))
      }, [sessions, filter])

      // What the bottom-left panel aggregates. It follows the selected node:
      // click a session and you get that session plus its subagents, click a
      // subagent and you get just it, click nothing and you get the filter.
      // (Project / hub clicks clear the selection and move the chip filter, so
      // they land on the third branch.)
      const scope = React.useMemo(() => {
        const node = selected && graph ? graph.nodeById.get(selected) : null
        if (node?.kind === 'sub' && node.session) {
          return {
            sessions: [node.session],
            label: `${T.scopePrefix} · ${T.scopeSub}：${node.session.title || T.noTitle}`,
          }
        }
        if (node?.kind === 'main' && node.session) {
          const tree = subtreeOf(node.id, sessions)
          const kids = Math.max(0, tree.length - 1)
          return {
            sessions: tree,
            label: `${T.scopePrefix} · ${node.session.title || T.noTitle}`
              + (kids ? ` 及 ${kids} 个子代理` : ''),
          }
        }
        if (filter.project !== '__all') {
          return {
            sessions: filtered,
            label: `${T.scopePrefix} · ${projName(filter.project)} · ${filtered.length} 个会话`,
          }
        }
        return { sessions: filtered, label: `${T.scopePrefix} · ${T.scopeAll} · ${filtered.length} 个` }
      }, [selected, graph, sessions, filtered, filter.project])

      const risky = sessions.filter(s => s.risk === 'warn' || s.risk === 'crit').length
      const critical = sessions.filter(s => s.risk === 'crit').length
      const active = sessions.filter(isActive).length
      const known = sessions.filter(s => s.ratio != null)
      const avg = known.length ? known.reduce((sum, s) => sum + s.ratio, 0) / known.length : null

      /**
       * After the prompt is on the clipboard: say where to paste it, and point
       * at the pane when that session happens to be on screen.
       * @param id - the session the prompt was written for.
       */
      /** 成功后的一次性 Star 提示：每次安装最多出现一次，点击/关闭后 90 天冷静期。 */
      function withStarAsk(text) {
        try {
          if (localStorage.getItem('aw.starAsked') === '1') return text
          localStorage.setItem('aw.starAsked', '1')
        } catch { return text }
        return `${text} · 用着顺手？给个 Star ⭐`
      }
      function handoffCopied(id) {
        setHandoffOpen(false)
        const session = sessions.find(s => s.id === id)
        const title = session?.title || T.noTitle
        setFlash(id ? { id, at: Date.now() } : null)
        const slot = panes.indexOf(id)
        if (slot >= 0) {
          setNotice(withStarAsk(`交接提示词已复制 · 请到第 ${slot + 1} 格《${title}》里粘贴发送`))
          return
        }
        // Not on screen. Say it in plain words ("not open in a pane"), because
        // "不在工作区" reads like the DSH workspace/project, which is a
        // different thing entirely.
        setNotice({
          text: `交接提示词已复制 · 《${title}》没有在窗格里打开`,
          action: {
            label: '载入窗格',
            run: () => {
              setPanes(prev => {
                const at = prev.findIndex(v => v === null)
                if (at >= 0) {
                  const next = [...prev]
                  next[at] = id
                  return next
                }
                return [...prev.slice(0, MAX_PANES - 1), id]
              })
              setView('workspace')
              setFlash({ id, at: Date.now() })
            },
          },
        })
      }

      // The flash is a three-beat animation; clear the flag once it has played.
      React.useEffect(() => {
        if (!flash) return undefined
        const timer = setTimeout(() => setFlash(null), 2600)
        return () => clearTimeout(timer)
      }, [flash])

      function openNative(id) {
        const c = window.__SESSION_MATRIX_CTX__
        const face = c && (typeof c.get === 'function' ? c.get('uiWorkspace') : c.uiWorkspace)
        try {
          if (face && typeof face.openSession === 'function') {
            face.openSession(id)
            return true
          }
          // No silent failure: a click that does nothing is indistinguishable
          // from a click that worked, so say which one it was.
          setNotice('当前环境没有 uiWorkspace.openSession，无法跳转到原生会话')
          return false
        } catch (error) {
          setNotice(`打开会话失败：${error?.message ?? error}`)
          return false
        }
      }

      /**
       * 把这个文件交回原生界面：先切到原生会话视图，右栏的会话表面挂上之后
       * 再把资源开进原生标签页。切换和挂载不是同一拍，所以要按拍重试，
       * 并用 `active()` 确认它真的接住了——静默失败比报错更难查。
       * @param sessionId - 文件所属会话。
       * @param address - `dsh-resource://` 地址。
       */
      function openNativeResource(sessionId, address) {
        if (!openNative(sessionId)) return
        let attempt = 0
        const tick = () => {
          attempt += 1
          let face = null
          try {
            const c = window.__SESSION_MATRIX_CTX__
            face = c && typeof c.get === 'function' ? c.get('sidebarRight') : null
          } catch { face = null }
          if (face && typeof face.openResourceIn === 'function') {
            try { face.openResourceIn(sessionId, address, {}) } catch { /* 表面未就绪 */ }
            let active = null
            try { active = typeof face.active === 'function' ? face.active() : null } catch { active = null }
            const hit = active && (active.contentId === address || active.address === address)
            if (hit) { setNotice('已在原生右栏打开'); return }
          }
          if (attempt < 10) { setTimeout(tick, 250); return }
          setNotice('原生右栏没有接住这个文件；可以稍后在原生会话里再点一次')
        }
        setTimeout(tick, 200)
      }

      /** 链接预览里的「在原生界面打开」：切回会话，再把 browser 标签开进原生右栏。 */
      function openNativeUrl(sessionId, url) {
        if (!openNative(sessionId)) return
        let attempt = 0
        const tick = () => {
          attempt += 1
          let face = null
          try {
            const c = window.__SESSION_MATRIX_CTX__
            face = c && typeof c.get === 'function' ? c.get('sidebarRight') : null
          } catch { face = null }
          if (face) {
            try {
              // openTabIn 不需要 mounted；切回原生后原 openTab 也会恢复可用。
              if (typeof face.openTabIn === 'function') {
                face.openTabIn(sessionId, 'browser', { params: { url } })
                setNotice(T.linkNative)
                return
              }
              if (typeof face.openTab === 'function') {
                face.openTab('browser', { params: { url } })
                setNotice(T.linkNative)
                return
              }
            } catch { /* 表面还没好 */ }
          }
          if (attempt < 10) { setTimeout(tick, 250); return }
          setNotice(T.linkUnsupported)
        }
        setTimeout(tick, 200)
      }

      return h('div', { className: 'aw', 'data-theme': theme, ref: rootRef }, [
        h('style', { key: 'css' }, CSS),

        h('header', { className: 'aw-hdr', key: 'hdr' }, [
          h('div', { className: 'aw-title', key: 't' }, [
            h(Icon, { key: 'i', name: 'network', size: 16 }),
            h('span', { key: 's' }, T.product),
            h('span', { key: 'sub', className: 'aw-sub' },
              `· ${filter.project === '__all' ? T.all : projName(filter.project)}`),
          ]),
          h('div', { className: 'aw-seg', key: 'v', role: 'tablist' }, [
            h('button', {
              key: 'w',
              role: 'tab',
              'aria-selected': view === 'workspace',
              onClick: () => setView('workspace'),
            }, T.viewWorkspace),
            h('button', {
              key: 'c',
              role: 'tab',
              'aria-selected': view === 'cockpit',
              onClick: () => setView('cockpit'),
            }, T.viewCockpit),
          ]),
          h('div', { className: 'aw-grow', key: 'g' }),
          // 搜索框不在顶栏：工作区在左栏、脉络在筛选行，两处都紧挨着被筛的列表

          // 峰谷价提醒放在「多少会话 / 多少需注意」左边，只做状态提示，
          // 不占按钮位，也不打断分栏协作。
          h(TariffBadge, { key: 'tariff', now: tariffNow }),

          h('div', { className: 'aw-stat', key: 'st' }, [
            h('span', {
              key: 'a',
              title: '当前筛选下的会话数（创建后从未使用过的空壳会话不计）',
            }, [h('b', { key: 'b' }, sessions.length), ` ${T.sessions}`]),
            // 活跃/平均占用下沉到 tooltip，顶栏只留两个数字

            display?.capabilities?.coldPending ? h('span', {
              key: 'e',
              title: '还有冷会话的投影没读完，下一轮刷新补齐；已读部分照常显示',
            }, [h('b', { key: 'b' }, display.capabilities.coldPending), ` ${T.pending}`]) : null,
            h('span', {
              key: 'd',
              className: `tip-r${risky ? ' risk' : ''}`,
              'data-tip': risky
                ? `${risky} 个会话已进入提醒区：注意 = 该会话压缩点 × ${Math.round(th.warnFactor * 100)}%，`
                  + `预警 = 压缩点 × ${Math.round(th.criticalFactor * 100)}%。压缩点按各自模型容量换算，`
                  + '不是固定的 70% / 85%'
                : `没有会话进入提醒区（注意 = 压缩点 × ${Math.round(th.warnFactor * 100)}%，`
                  + `预警 = 压缩点 × ${Math.round(th.criticalFactor * 100)}%）`,
            }, risky ? `${risky} ${T.needAttention}` : T.noRisk),
          ]),
          // 有新版本才出现：点击直接落到插件页的详情（那里有「更新」按钮）
          ver.updateAvailable ? h('button', {
            key: 'upd',
            className: 'aw-btn ghost aw-upd tip-r',
            type: 'button',
            'data-tip': `新版本 v${ver.latest} 可用 — 点击到插件页更新（当前 v${ver.current ?? '?'}）`,
            onClick: ev => {
              if (NAV && typeof NAV.openBundle === 'function') {
                try { NAV.openBundle('dsh-session-matrix'); ev.preventDefault(); return } catch { /* fall through */ }
              }
              window.location.href = RELEASES
            },
          }, [`v${ver.latest} ↑`]) : null,
          h('a', {
            key: 'star',
            className: 'aw-btn ghost aw-link tip-r',
            href: REPO,
            target: '_blank',
            rel: 'noreferrer',
            'data-external': '1',
            'data-tip': T.star,
            'aria-label': T.star,
          }, h(StarIcon, { key: 'i' })),
          h('div', { key: 'more', className: 'aw-more', ref: moreRef }, [
            h('button', {
              key: 'b',
              className: `aw-btn ghost tip-r${moreOpen ? ' on' : ''}`,
              type: 'button',
              'data-tip': T.more,
              'aria-label': T.more,
              onClick: () => setMoreOpen(v => !v),
            }, h(MoreIcon, { key: 'i' })),
            moreOpen ? h('div', { key: 'p', className: 'aw-pop', role: 'dialog' }, [
              h('div', { key: 'v', className: 'aw-pop-row' }, [
                h('span', { key: 'k' }, '版本'),
                h('span', { key: 'val' }, `${ver.current ?? '—'}${ver.updateAvailable ? ` → ${ver.latest}` : ver.latest ? ' · 最新' : ''}`),
              ]),
              h('div', { key: 'b', className: 'aw-pop-row' }, [
                h('span', { key: 'k' }, T.budget),
                h('span', { key: 'val', style: { display: 'flex', alignItems: 'center', gap: 4 } }, [
                  h('input', {
                    key: 'i',
                    type: 'number',
                    min: 0,
                    step: 1,
                    value: budget || '',
                    placeholder: '不限',
                    style: { width: 62 },
                    onChange: ev => saveBudget(ev.target.value),
                  }),
                  '元/天',
                ]),
              ]),
              h('div', { key: 'a', className: 'aw-pop-act' }, [
                h('button', {
                  key: 'g',
                  className: 'aw-btn ghost',
                  type: 'button',
                  onClick: () => {
                    setMoreOpen(false)
                    setView('workspace')
                    setTourOpen(true)
                  },
                }, T.guideReplay),
                h('button', {
                  key: 'd',
                  className: 'aw-btn ghost',
                  type: 'button',
                  onClick: async () => {
                    const text = [
                      `dsh-session-matrix ${ver.current ?? 'unknown'}`,
                      `latest: ${ver.latest ?? '—'}`,
                      `dsh: ${display?.capabilities?.dshVersion ?? '—'}`,
                      `theme: ${theme}`,
                      `sessions: ${sessions.length} (risk ${risky ?? 0})`,
                      // `contextProjections` 只说明核心投影服务在不在；真正决定
                      // 有没有 dsh-context 的是 projectionKeys 里有没有 contextTimeline。
                      `projections: ${Array.isArray(display?.capabilities?.projectionKeys) && display.capabilities.projectionKeys.includes('contextTimeline') ? 'yes' : 'no'}`,
                      `capabilities: ${JSON.stringify(display?.capabilities ?? {})}`,
                      `locale: ${navigator.language}`,
                      `ua: ${navigator.userAgent}`,
                    ].join('\n')
                    // 桌面壳里 navigator.clipboard 常被权限拒绝；复用交接词
                    // 那条复制链（clipboard → execCommand），最后才提示手工复制。
                    const how = await copyToClipboard(text)
                    if (how === 'manual') {
                      setDiagText(text)
                      setNotice(null)
                    } else {
                      setNotice('诊断信息已复制')
                    }
                  },
                }, T.diagnostics),
              ]),
            ]) : null,
          ]),
          // Handoff entry. Always available, because a handoff is not only for a
          // full context: changing model, handing the work to another agent, or
          // picking it up tomorrow all need the same prompt.
          h('span', { key: 'ho', className: 'aw-hbtn' }, [
            h('button', {
              key: 'b',
              className: 'aw-btn ghost aw-handoff',
              type: 'button',
              'aria-haspopup': 'dialog',
              title: T.handoffTitle,
              onClick: () => setHandoffOpen(true),
            }, [
              h(Icon, { key: 'i', name: 'handoff', size: 14 }),
              h('span', { key: 'k', className: 'aw-hbtn-k' }, T.handoff),
            ]),
            // A dot, not a red button: a whole warning-coloured button in the
            // toolbar shouts, and this is an offer, not an alarm.
            risky ? h('span', {
              key: 'd',
              className: `aw-hbtn-dot${critical ? ' crit' : ''}`,
              title: critical
                ? `${critical} 个会话已到临界线`
                : `${risky} 个会话进入注意区`,
            }) : null,
            h('span', { key: 't', className: 'aw-tip', role: 'tooltip' }, [
              h('b', { key: 'a' }, T.handoffTitle),
              h('div', { key: 'b' }, T.handoffTip),
              h('div', { key: 'c', className: 'sub' }, T.handoffTip2),
            ]),
          ]),
          h('button', {
            key: 'rf',
            className: 'aw-btn ghost tip-r',
            'data-tip': '立即从宿主重新读取一次（跳过 45 秒缓存）。面板开着的这期间每 15 秒自动刷新，'
              + '窗口隐藏时暂停，一般不需要手动点',
            'aria-label': T.refresh,
            onClick: () => { if (!busy) load(true) },
            disabled: busy,
            'aria-busy': busy ? 'true' : 'false',
          }, h('span', { key: 'i', className: busy ? 'aw-rot' : undefined },
            h(Icon, { name: 'refresh', size: 14 }))),
        ].filter(Boolean)),

        // The toast floats over whatever sits at the bottom of the current
        // view: the native composer in the workspace, the three modules in the
        // cockpit. Clear both instead of covering the input box.
        notice ? h('div', {
          key: 'toast',
          className: 'aw-toast',
          role: 'status',
          // 136px clears the native composer (~120px) in the workspace; 296px
          // clears the three bottom modules in the cockpit.
          style: { bottom: view === 'cockpit' ? 296 : 136 },
        }, [
          h('span', { key: 't' }, typeof notice === 'string' ? notice : notice.text),
          notice?.action ? h('button', {
            key: 'a',
            className: 'aw-btn ghost',
            style: { height: 22, marginLeft: 10, padding: '0 8px' },
            type: 'button',
            onClick: () => { notice.action.run(); setNotice(null) },
          }, notice.action.label) : null,
        ].filter(Boolean)) : null,

        // 文件预览层：遮罩 + 居中卡片，Esc / 右上角关闭。
        // key 带上地址：换文件时重新挂载，别把上一份的行数和字节数带过来。
        preview ? h(FilePreview, {
          key: 'prev:' + preview.address + ':' + (preview.line || ''),
          sessionId: preview.sessionId,
          address: preview.address,
          path: preview.path,
          line: preview.line,
          onClose: () => setPreview(null),
          onOpenNative: openNativeResource,
        }) : null,

        // 网址预览层：不自动切面板；切回原生由底部按钮显式触发。
        linkPreview ? h(LinkPreview, {
          key: 'lp:' + linkPreview.url,
          url: linkPreview.url,
          sessionId: linkPreview.sessionId,
          onClose: () => setLinkPreview(null),
          onOpenNative: () => {
            const { url, sessionId } = linkPreview
            setLinkPreview(null)
            if (sessionId) openNativeUrl(sessionId, url)
          },
        }) : null,

        tourOpen ? h(Tour, { key: 'tour', rootRef, onClose: closeTour }) : null,

        diagText ? h('div', { key: 'diag', className: 'aw-modal' }, [
          h('div', { key: 'c', className: 'aw-diag' }, [
            h('div', { key: 'h', className: 'aw-diag-h' }, [
              h('span', { key: 't' }, '诊断信息'),
              h('button', {
                key: 'x', className: 'aw-btn ghost', type: 'button',
                onClick: () => setDiagText(null),
              }, '关闭'),
            ]),
            h('div', { key: 'n', className: 'aw-diag-n' },
              '当前环境不允许直接写剪贴板，请全选下面的文本复制（Ctrl+C）。'),
            h('textarea', {
              key: 'a', className: 'aw-diag-a', readOnly: true, value: diagText,
              onFocus: ev => ev.target.select(),
            }),
          ]),
        ]) : null,

        handoffOpen ? h(Boundary, { key: 'hb' }, h(HandoffModal, {
          key: 'handoff',
          sessions,
          // Preselect what the user is actually looking at: in the workspace
          // that is the pane on screen, in the cockpit it is the selected node.
          // (A stale persisted selection used to win here, so the dialog could
          // preselect a session that is nowhere on screen.)
          preset: view === 'workspace'
            ? (panes.find(Boolean) ?? selected)
            : (selected ?? panes.find(Boolean)),
          paneIds: panes.filter(Boolean),
          th,
          onClose: () => setHandoffOpen(false),
          onCopied: handoffCopied,
        })) : null,

        error ? h('div', { className: 'aw-err', key: 'err' }, [
          h('div', { key: 'a' }, T.loadFail),
          h('code', { key: 'b' }, String(error.message ?? error)),
          h('div', { key: 'c' }, T.loadFailHint),
        ]) : view === 'workspace'
          ? h(WorkspaceView, {
            key: 'ws',
            sessions: filtered,
            allSessions: sessions,
            projects,
            allProjects: data?.projects ?? [],
            filter,
            setFilter,
            panes,
            setPanes,
            onOpenNative: openNative,
            pendingRef,
            notify: setNotice,
            persistPending,
            liveIds,
            onLiveTurn,
            railW,
            onRailW: setRail,
            kit,
            th,
            flashId: flash?.id ?? null,
          })
          : h('div', { className: 'aw-main', key: 'ck' }, [
            h('div', { className: 'aw-toolbar', key: 'tb' }, [
              h('div', { className: 'aw-field', key: 'q', style: { width: 220, flex: '0 0 auto' } }, [
                h(Icon, { key: 'i', name: 'search', size: 14 }),
                h('input', {
                  key: 'in',
                  value: filter.query,
                  placeholder: T.search,
                  onChange: ev => setFilter({ ...filter, query: ev.target.value }),
                }),
              ]),
              h('button', {
                key: '__all',
                className: 'aw-chip',
                'aria-pressed': filter.project === '__all',
                onClick: () => setFilter({ ...filter, project: '__all' }),
              }, [h('span', { key: 't' }, T.all), h('span', { key: 'n', className: 'n' }, sessions.length)]),
              projects.map(p => h('button', {
                key: p.title || '__ungrouped',
                className: 'aw-chip',
                title: p.title ? undefined : '这些会话的目录不属于任何工作空间',
                'aria-pressed': filter.project === p.title,
                onClick: () => setFilter({ ...filter, project: p.title }),
              }, [h('span', { key: 't' }, projName(p.title)),
                h('span', { key: 'n', className: 'n' }, p.count)])),
              h('div', { className: 'aw-grow', key: 'g' }),
              h('button', {
                key: 'demo',
                className: `aw-btn${demo ? ' on' : ''}`,
                title: '把占用率放大以预览预警配色（仅影响显示）',
                onClick: () => setDemo(!demo),
              }, demo ? T.restore : T.previewRisk),
              h('div', { className: 'aw-legend', key: 'lg' }, [
                h('span', { key: 'a', title: '主会话：你自己开的会话' }, [
                  h('i', { key: 'd', className: 'aw-dot', style: { background: 'var(--dsw-alias-label-secondary)' } }),
                  T.main,
                ]),
                h('span', { key: 'b', title: '子代理会话：由主会话派生，可查看但不能直接对话' }, [
                  h('i', { key: 'd', className: 'aw-dot', style: { background: 'var(--dsw-alias-label-tertiary)' } }),
                  T.sub,
                ]),
                h('span', {
                  key: 'c',
                  title: `注意：占用达到该会话压缩点的 ${Math.round(th.warnFactor * 100)}%。`
                    + '压缩点按各自模型的窗口与输出预留换算（常见 1M 窗口约 56%–69%），'
                    + '所以这里不写死一个百分比',
                }, [
                  h('i', { key: 'd', className: 'aw-dot', style: { background: 'var(--dsw-alias-state-warn-primary)' } }),
                  T.levelWarn,
                ]),
                h('span', {
                  key: 'd',
                  title: `预警：占用达到压缩点的 ${Math.round(th.criticalFactor * 100)}%，`
                    + '再往下就会真的触发自动压缩（历史被摘要替换）',
                }, [
                  h('i', { key: 'd', className: 'aw-dot', style: { background: 'var(--dsw-alias-state-error-primary)' } }),
                  T.levelCrit,
                ]),
              ]),
            ]),
            h('div', { className: 'aw-canvas', key: 'cv', ref: stageRef },
              h(NetworkMemo, {
                graph,
                selected,
                onSelect: setSelected,
                onProject: name => setFilter({ ...filter, project: name }),
                // Only the sessions the user is actually watching get flow.
                pinned: panes.filter(Boolean),
              })),
            h('div', {
              className: 'aw-bot', key: 'bot',
              style: { gridTemplateColumns: botCols[0] + 'fr 8px ' + botCols[1] + 'fr 8px ' + botCols[2] + 'fr' },
            }, [
              h(Composition, { key: 'c', sessions: scope.sessions, pricing, scopeLabel: scope.label, budget }),
              h('div', {
                key: 'h1', className: 'aw-bot-h',
                onPointerDown: botHandleDown(0), onPointerMove: botHandleMove, onPointerUp: botHandleUp,
              }),
              h(Matrix, { key: 'm', sessions: filtered, selected, onSelect: setSelected, th }),
              h('div', {
                key: 'h2', className: 'aw-bot-h',
                onPointerDown: botHandleDown(1), onPointerMove: botHandleMove, onPointerUp: botHandleUp,
              }),
              h(Inspector, { key: 'i', session: selectedSession, onOpen: openNative, th }),
            ]),
          ]),
      ])
    }

    /* ══════════════════ registration ══════════════════ */

    function SidebarIcon(props) {
      const size = props?.size ?? 16
      const active = props?.active === true
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round',
        style: { opacity: active ? 1 : 0.75 },
      }, [
        h('circle', { key: 'a', cx: 2.6, cy: 8, r: 1.3, fill: 'currentColor', stroke: 'none' }),
        h('circle', { key: 'b', cx: 8, cy: 4, r: 1.1 }),
        h('circle', { key: 'c', cx: 8, cy: 12, r: 1.1 }),
        h('circle', { key: 'd', cx: 13.4, cy: 6, r: 1.1 }),
        h('circle', { key: 'e', cx: 13.4, cy: 11, r: 1.1 }),
        h('path', { key: 'f', d: 'M2.6 8L8 4M2.6 8L8 12M8 4l5.4 2M8 12l5.4-1' }),
      ])
    }

    return {
      inject: ['slots', 'sessions', 'locale'],
      apply(ctx) {
        window.__SESSION_MATRIX_CTX__ = ctx
        HOST_CTX = ctx

        // 宿主语言：en* 时覆盖文案（v1 只覆盖主界面，深度提示保持中文）
        try {
          // getLocale() 返回的是快照对象 { active, locales, revision }，不是字符串
          const raw = ctx.locale?.getLocale?.()
          const loc = String(typeof raw === 'string' ? raw : (raw?.active ?? ''))
          if (/^en/i.test(loc)) Object.assign(T, T_EN)
        } catch { /* locale 不可用时保持中文 */ }

        // 插件页导航服务：0.2.2-rc.1+ 才有；旧宿主缺失时自动回退 GitHub
        try {
          ctx.inject(['pluginNavigation'], scope => {
            NAV = scope.pluginNavigation ?? null
          })
        } catch { /* older host: no plugin panel navigation */ }

        if (ctx.locale && typeof ctx.locale.register === 'function') {
          ctx.effect(() => ctx.locale.register('sessionMatrix', {
            zh: { title: '会话矩阵工作台' },
            en: { title: 'Session Matrix' },
          }), 'dsh-session-matrix: locale')
        }

        // The session-scoped child slot is what makes the renderer inject
        // `SessionProvider` + `renderFactorySlot` into this panel. Registration
        // is guarded: if the Host lacks the session scope adapter (a trimmed
        // profile) the entry would throw SlotAssemblyError and the whole main
        // area would go blank, so we fall back to a panel without children.
        try {
          ctx.slots.inject('main', () => ctx.slots.register({
            name: 'main',
            key: 'dsh-session-matrix',
            locale: 'sessionMatrix',
            children: {
              'dsh-session-matrix.pane': { kind: 'single', scope: 'session' },
            },
          }, props => h(Boundary, null, h(Workbench, props))))
        } catch (error) {
          console.error('dsh-session-matrix: native registration failed, falling back', error)
          try {
            ctx.slots.inject('main', () => ctx.slots.register({
              name: 'main',
              key: 'dsh-session-matrix',
              locale: 'sessionMatrix',
            }, props => h(Boundary, null, h(Workbench, props))))
          } catch (second) {
            console.error('dsh-session-matrix: fallback registration failed', second)
          }
        }

        try {
          ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
            name: 'sidebar.panellist',
            id: 'dsh-session-matrix',
            order: 40,
            // Without `label` the sidebar falls back to the raw entry id —
            // which is why this panel used to read the raw entry id.
            label: () => '会话矩阵工作台',
            locale: 'sessionMatrix',
          }, SidebarIcon))
        } catch (error) {
          console.error('dsh-session-matrix: sidebar entry registration failed', error)
        }
      },
    }
  },
})
