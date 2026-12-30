# Changelog

按 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 组织，版本号遵循语义化。

## [0.21.8] — 2026-12-30

### 修复

- **交接不再共用最新指针，避免并行会话读错交接**：`lib/handoff/v1.md` 不再要求创建或覆盖共享的 `HANDOFF-CURRENT.md`。每个会话只写自己的 `HANDOFF-{{HANDOFF_ID}}.md`；接管消息必须包含本次交接文件的绝对路径，新会话先读它并按其中关键文件继续，忽略旧的 `HANDOFF-CURRENT.md`。同一工作目录里 A、B 先后交接时，A 的接管消息不会再读到 B 的交接。
- **交接文件名精确到秒**：`HANDOFF_ID` 由 `YYYYMMDD-HHmm` 改为 `YYYYMMDD-HHmmss`，同一分钟内两次并发交接不再共用文件名。
- **只读环境的接管消息**：写不了盘时，接管消息改为说明未落盘、完整内容见用户上一条消息，不再给出不存在的文件路径。
- **文档口径**：`docs/31-功能全览.md` 移除早已取消的「会话自检」描述，改为当前的证据纪律与已否决方案记录；测试数与模块说明同步。

### 新增

- `test/host.test.mjs` 补充交接协议断言：模板不再要求覆盖共享指针、接管消息指向本次时间戳文件、时间戳含秒且同分钟不同秒生成不同文件名（全量 10 个测试文件 151 项 + 43 个会话比对通过）。

## [0.21.7] — 2026-12-26

> 原 0.21.6（2027 节假日修复）未单独发布，与 0.21.7（DSH 0.4.x 兼容修复）合并为本版。

### 修复

- **补齐 2027 年法定节假日日历（实际计费逻辑）**：依据国务院办公厅《关于2027年部分节假日安排的通知》（国办发明电〔2026〕10号，2026-11-05 公布，含「2月5日应为周五」脚注更正），补齐元旦 1/1–1/3、春节 2/5–2/13、清明 4/3–4/5、劳动节 5/1–5/5、端午 6/9、中秋 9/15、国庆 10/1–10/7 共 29 天，以及 5 个调休上班日（1/31、2/14、5/8、9/26、10/9，仅作记录，仍按周末谷时）。此前节假日表只有 2026 年，2027 年落在工作日的法定节假日（元旦、端午、中秋等）会被误按峰时 ×2 计费。
- **未覆盖年份显式提示数据不完整**：`tariffOf()` / `calendarCoverageFor()` 返回 `covered` 与覆盖年份范围；`splitUsageEvents()` 返回 `uncoveredYears`；payload 的 `pricing.holidayCalendar` 与会话行 `costUncoveredYears` / `costCalendarIncomplete` 透传覆盖率。顶栏峰谷徽标在未覆盖年份加 `?` 与虚线边框并给出说明，预估费用与范围合计同样标注「数据不完整」，不再静默按普通工作日给出看似准确的估算。
- **「打开所在文件夹」适配新宿主**：`session/openWorkspacePath` 自 DSH 0.2.3-alpha.3 起迁到 `desktopFiles/open`（参数不变，0.4.0-alpha.1 已彻底移除旧方法）。插件新增 `revealFace()`：优先 `remote:desktopFiles` / `remote.desktopFiles` 的 `open({ path, action: 'reveal' })` 与 `canOpen()`，旧宿主（≤0.2.3-alpha.2）回退 `remote:session.openWorkspacePath` / `canOpenWorkspacePath`，两条链路都做 `remote:` / `remote.` 双键与 carrier namespace 兜底。
- **兼容声明补齐**：`package.json` 的 `dsh.compatibility.dshReleases` 增加 `"0.4.0-alpha.1+": "compatible"`。已核实宿主门禁（`plugin-compatibility.ts`，0.3.0-rc.5 与 0.4.0-alpha.1 相同）只解析 `engines.dsh` 并以 `includePrerelease` 匹配，`dshReleases` 仅作目录元数据；`>=0.2.2-rc.1` 本就放行 0.4.0-alpha.1。
- **审核修正（Host 管线与顶栏倒计时）**：Host 两处 `LOG_SPLITS` 落盘补上 `uncoveredYears`（原遗漏导致 `costCalendarIncomplete` 恒为 false、未覆盖提示实际不出现，新增 Host 端到端测试锁死）；顶栏 `peakSwitch()` 只认峰谷变化，不再把跨年进入未覆盖年份当成「X 后进入峰时」，当前或下一次切换落在未覆盖年份时不显示倒计时，覆盖年份文案统一为 `2026–2027`。

### 重构

- **日历数据与峰谷判断解耦**：新增纯数据模块 `lib/holiday-calendar.js`（按年存放国务院通知原文出处、放假日期、调休日期与 `COVERAGE` 元数据）及 `scripts/sync-calendar.mjs`。`lib/usage-split.js` 只消费规则与覆盖率，`lib/client.js` 消费自动生成的同款日历快照；`test/holiday-calendar.test.mjs` 校验两处数据零漂移，并逐日比对顶栏与计费判定。新增年份只需补一条日历数据，不再改计费核心或 UI 逻辑。运行时模块数由 3 变为 4。

### 新增

- `test/holiday-calendar.test.mjs`（20 条）：2027 七个节假日逐日全天谷时、普通工作日/周末、跨年边界（含 UTC 与北京时间跨越）、调休周末、未覆盖年份提示、顶栏与历史费用估算 2026–2028 逐日一致性、跨年覆盖率变化不被当成峰谷切换、未覆盖年份不显示倒计时。
- `test/remote-service-keys.test.mjs` 扩到 14 条：新增 `revealFace` 行为测试（desktopFiles 优先、旧 session 回退、carrier 兜底、canOpen 缺失时保守显示），并增加整份 `lib/client.js` 语法解析守卫（防止片段抽取式测试漏掉整文件语法错误）；注明单元测试使用模拟面，不替代真实宿主验证。
- `test/host.test.mjs`（43 条）：新增 `pricing.holidayCalendar` 覆盖元数据检查，以及 2028 事件经 `sessionPersistence` → `LOG_SPLITS` → 会话行 `costUncoveredYears` / `costCalendarIncomplete` 的端到端测试。

### 文档

- README（中/英）、llms.txt、`docs/31-功能全览.md`：补充 2026–2027 年日历来源与未覆盖年份提示、0.4.x 适配说明、真实宿主实测范围与 requirements 表；运行时模块数统一为四个 JS 模块，当前版本与实测宿主信息对齐 0.21.7；「打开所在文件夹」改为 `remote:desktopFiles.open` 口径。

### 真实宿主实测

- **0.4.0-alpha.1**（隔离环境 + Playwright）：插件加载零 JS 报错；多 Pane 嵌入、会话切换、关闭/重开、页面重载、新建会话与工作区下拉换格、智能体脉络、`remote:workspaceFiles.read` 真实文件读取通过；`revealFace()` 解析到真实 `remote:desktopFiles` 且 `canOpen()` 返回 `{ ok: true, value: true }`。
- **0.3.0-rc.5**（桌面客户端，用户实机）：真实发送消息、发送后 composer 无残留、「打开所在文件夹」在资源管理器定位文件均实测通过。
- 0.2.2-rc.x 旧链路（≤0.2.3-alpha.2 的 `remote:session.openWorkspacePath` 回退）由未改动的原逻辑与模拟单测覆盖，本轮未在 0.2.2 真实宿主重跑。

## [0.21.5] — 2026-12-24

### 修复

- **兼容 Cordis 0.4 关联服务键**：官方 `0.4.0-alpha.1` 起关联服务键由 `remote.<namespace>` 改为 `remote:<namespace>`（当前版本对旧键静默兼容，后续破坏性版本将移除）。文件预览与「打开所在文件夹」改为优先取 `remote:workspaceFiles` / `remote:session`，旧宿主自动回退 `remote.workspaceFiles` / `remote.session`，一个安装包跨 0.2.2 / 0.3.x / 0.4.x 通用。
- **文档口径对齐**：README 与 llms.txt 中「压缩次数」的来源说明从 `compact-checkpoint` 更正为 0.21.4 实际采用的 `compaction/summary` 成功事务（按 `compactionId` 去重），并注明 `compaction/prune` 单列、不并入压缩次数与风险判定；`docs/31-功能全览.md` 补入 0.21.4 KV 缓存过期提示，并订正日志预算（12 文件 / 64 MB）与模块数（三个 JS 模块）。

### 新增

- **服务键兼容性回归测试**：`test/remote-service-keys.test.mjs`（8 条），验证新键优先、旧键兜底、异常吞掉与静态防回归。

### 兼容性核查

- 逐条核对官方 `0.3.0-rc.2`～`rc.5`、`0.4.0-alpha.1` 升级指南：`ctx.on()` 第三参数布尔简写改 `EventOptions` 只影响三参数调用（本插件均为两参数）；`session/page` 移除、`compaction-basic` 检查点文本格式、`AgentFactory.start`、子代理结构化输出、`workflow`/`Ralph` 移除等均不涉及本插件。

## [0.21.4] — 2026-12-13

### 新增

- **「KV 缓存或许已过期」提示**：分栏头部、上下文占用旁的一行小徽标。距上次真人请求
  超过保留窗口（**Agent 约 3 天 / Chat 约 7 天**，按会话的 `agentPreset` 区分）时出现；
  悬停用与占用提示同款预览卡解释：官方口径「缓存不再使用后会自动被清空，时间一般为
  几个小时到几天」（尽力而为、无固定 TTL）、超期续聊大概率按缓存未命中重新计费且首字
  更慢、压缩会改写前缀使命中率重置。发消息后 `lastPromptAt` 推进，徽标自动消失。
  数据源：`sessionListMetadata.lastPromptAt`（只由真人 user/message 推进）+ `agentPreset`
  投影；两者缺失时静默不显示。
- **压缩计数回归测试**：新增 `test/compaction-count.test.mjs`（7 条）：成功事务去重计数、
  多事务累加、失败事务排除、prune 单列、`lastCompactionAt` 不被 prune 推进、旧格式
  checkpoint 兜底、普通消息不误计。

### 修复

- **「压缩次数」虚高（prune 被当成压缩次数）**：`compactions` 此前把 `compaction/prune`
  事件并入计数，而 prune 是**每条被裁剪的工具结果一条事件**——真机日志实测同一次裁剪
  可产生 24 条事件，一路把 6 次压缩显示成 30 次。修复：全量压缩改数 `compaction/summary`
  （0.3.0 成功事务在提交步与 checkpoint 同写；失败只有 `compaction/end`+error，天然排除），
  按 `compactionId` 去重；prune 单独计数（`prunes` 字段），**不参与风险矩阵**；
  `lastCompactionAt` 只认全量压缩，「压缩后十分钟降级」不再被裁剪触发；
  `firstApproach`（首次逼近临界线的降级）不再因裁剪而失效。口径与 0.3.0 源码、
  社区插件 dsh-compaction-counter、dsh-context（compactions/prunes 分列）一致。
- **「面板里压缩数字时有时无/比预期少」**：统计有每轮预算，冷启动时大日志一轮就吃满，
  谁先有数字取决于列表顺序。修复：预算放大到 12 个会话 / 64MB 并加**墙钟上限**；
  收集顺序改为**宿主当前打开（live）的会话优先、其次按最近真人请求倒序、再看面板选中
  （focus 插队）**；文件回退路径不再按体积升序（大会话是压缩的重灾区，最该先读）。

### 性能

- **首屏不再等日志解析**：`overview` 此前串行 `await` 一轮日志读取（12 个文件、真机
  13–20MB 的 zstd 解压 + 数千行解析）才返回，分栏恢复和脉络首屏都卡在这上面。改为：
  先返回会话行，日志统计交给**单飞后台任务**（`scheduleLogStats`），跑完标记 dirty，
  下一轮带上数字；任务在 collect 尾部启动（与投影读取并行会在宿主服务上互卡，实测
  `reading` 永久为真、数字一个都不来）。
- **客户端补拉**：payload 新增 `stats.pending`（真实缺口：未覆盖且未超限的会话数 +
  被预算延后的文件数）。大于 0 时按 0.5s→1.2s→2.5s→5s→8s 补拉，最多 5 次——压缩次数
  在 1–3 秒内到位，不再等 15 秒的常规轮询。不报 `reading`（payload 缓存 45 秒，瞬时状态
  冻在快照里会让客户端误以为任务永不结束）。
- **首屏投影并发 4 → 8**：投影读取是进程内调用，4 路并发让 50 会话的首页要 ~1.3s 才出
  第一行；实测冷启动 overview 684ms → 451ms（拆解：列表 5–28ms、投影 309ms、组行 <1ms）。
- **单次读取超时**：`splitFromPersistence` 的 `open/read` 加 4 秒超时并清理 inflight 占位，
  避免一个卡住的句柄把后续每一轮都挂死（`raceTimeout`）。
- **脉络首屏**：图布局与列表全部走 memo，实测 16 会话 / 123 节点首帧 **79ms**。
- **每轮都调度统计**：会话修订号变了（新压缩、新的峰谷用量）也能重算；未变会话只花一次
  `stat`，读缓存命中，不解析、不标脏（避免每 15 秒把所有嵌入分栏重挂一遍）。

### 变更

- **脉络详情去重（方案 A）**：「上下文构成」只讲构成（构成条 + 七类图例，图例行显示
  「百分比 + token 数」、悬停高亮、点击钉住）；「会话详情」只讲事实（8 格：已用/容量/
  占用率/轮次·步数/预估费用/缓存命中/累计输入/请求 + 近 N 天活跃面积曲线 + 已压缩/裁剪
  行）；「会话概览」4 列并为 3 列（会话/模型/占用·压缩点）。同一份数据不再两处渲染。
- **构成区页脚**：预估费用 / 缓存命中 / 请求 三栏对齐；选多个会话时变为范围合计。
- **KV 徽标防重叠**：容器查询在 Electron 里不生效，改用 ResizeObserver 实测宽度三档降级
  （隐藏缩放松紧器 → 收「上下文占用」标签 → 徽标只留琥珀圆点），实测双分栏 324px 无溢出。
  **注**：承载 `[data-tip]` 的元素不得 `overflow:hidden`，否则悬浮卡被裁掉（踩过两次）。
- **交接弹窗**：移除「其他会话…」下拉（多余入口），交接对象只保留按离压缩线最近排序的卡片。

## [0.21.3] — 2026-12-13

### 修复

- **「面板内新建会话时选了工作区，对话仍落到默认工作区」**：嵌入新建页的工作区下拉
  此前只改 UI 状态——宿主工厂契约（`WorkspaceSelectedHandler`）要求实现方
  `onWorkspaceSelected(workspaceId, adopt)`「解析所选工作区的空白会话并显示到本处」，
  主视图的实现是 `openWorkspace → replaceMain`，而嵌入窗格没传这个回调，选择被静默
  丢弃，消息仍发进 `connectWorkspace` 创建时所在的工作区。修复：实现嵌入版等价语义——
  `connectWorkspace(所选工作区)` 解析（复用/新建）该工作区的空白会话 → 换格显示 →
  `adopt(newId)` 搬运 composer 草稿 → 挂起表迁移（旧空白退回原工作区供后续复用，
  新会话继承豁免，项目名同步）。
  - **adopt 时序**：宿主 `moveDraft` 要求新会话已有 sessions-store binding（打开态）；
    主视图是 replaceMain 先开再调，嵌入窗格换格靠 React 异步挂载——用临时 retain
    先行打开（窗格稍后自己 retain，引用计数安全），adopt 完成即释放。
  - **挪移边界**：所选工作区的空白会话已显示在别的窗格时挪移过来（与 create-move
    同语义），不产生双格同会话。
  - 失败路径：宿主拒绝（如工作区不可用）时通知 + 抛回工厂，下拉回弹到当前工作区；
    诊断环新增 `workspace-pick`/`workspace-pick-move`/`workspace-pick-failed`。
  - 0.3.0-rc.1 隔离环境 e2e（注册表注入双工作区）实测：选 second-workspace →
    窗格换格 + chip 显示所选工作区 + `workspace-pick` trace；发消息后宿主注册表
    `workspace.json` 确认会话归属 second-workspace 而非默认工作区。

## [0.21.2] — 2026-12-13

> **这是 0.19.4 之后的首个稳定发布。** 0.20.0–0.21.1 期间的核心改动在此做一次汇总；
> 各版本的完整条目见下方对应小节。

### 自 0.19.4 以来的累积变化

- **DSH 0.3.0 全面适配（0.20.0）**：投影读取迁移到 `sessionQuery.observeSession`
  （0.3.0 唯一存续的读取面）+ `sessionProjections.getProjections`；旧宿主自动回退
  `snapshot`/`inspectSession`，`capabilities.sessionReadFace` 报告当前生效面。
  桌面 0.2.2-rc.x、npm 0.3.0/0.3.0-rc.1 三端实测兼容。
- **空态新建会话（0.21.0）**：空窗格新增「新建会话」大按钮，面板内嵌**原生新建页**
  （鲸鱼/工作区下拉/对话模式选择器/composer），不离开插件；点击哪个分栏就落在哪个分栏，
  复用已有空白会话而不重复新建；挂起表 localStorage 持久化，跨刷新恢复。
- **「新建会话自动退出」根因修复（0.21.0）**：blank 会话按 hero 相位渲染（宿主对
  blank + active 画的是不可用态）；移除工作区视图里第二条无保护的窗格修剪 effect
  （自动退出的真凶）；修剪集中在单一有 trace、有挂起表保护的位置。
- **「发消息后新建页与对话交叠」系列修复（0.21.1 → 0.21.2）**：相位翻转不再依赖
  wire 的滞后 turns/blank——0.21.1 用对话特征信号（消息行元素/用量文本）实时自愈；
  0.21.2 升级为**发送意图确认**：composer 清空即翻转（Enter 后实测 344ms，模型思考
  期间就切走，不再等回复）；并修复桌面端翻转后已发送文本残留回输入框的问题
  （3 秒窗口内精确匹配清空）。
- **通用交接提示词净化（0.21.0/0.21.1）**：正文不再携带会话标题与协议版本行
  （占位符仅 HANDOFF_ID/DATE；旧模板的 `{{SESSION_TITLE}}` 渲染端仍兼容替换），
  宿主模板缓存 mtime 感知。
- **诊断体系**：`window.__SMX_DEBUG__()` 诊断环（最近 80 条全生命周期 trace，
  含 `live-send`/`live-turn`/`pane-phase-flip`/`composer-residue-clear` 等），
  远程定位不再靠猜。

### 修复

- **「发送后新建页要等模型回复才消失」（0.21.1 修复的翻转时机仍被思考期绑架）**：0.21.1
  的相位翻转全部依赖对话区内容检测（消息行元素 / 「用量 X tok」文本），而模型思考期间这些
  信号一个都不出现——真机上新建页要挂满整个思考期，直到结果返回才有消息行可检。修复：新增
  **发送意图确认**主路径——按 Enter 或点发送按钮时记下 composer 文本，80ms 轮询里发现
  composer 被清空（发送的唯一即时痕迹，不依赖对话区任何渲染）立即翻转相位；0.21.1 的内容
  检测降级为兜底路径（覆盖语音、粘贴发送等未被捕获的发送方式）。
  - 确认窗口 2.5 秒，且只认「清空/卸载」不认「文本变化」：pointerdown 在任何按钮上都会
    预记录（含模式选择器），用户点完模式继续打字属于文本变化而非发送，不得误翻转。
  - 0.3.0-rc.1 隔离环境 e2e 实测：Enter 后 **344ms** 完成翻转（此刻 wire 的 turns 仍为
    null、回复尚未渲染），诊断环 `reason=send-confirmed`，3 秒与 20 秒采样均稳定 active
    不回退；插件测试套件全绿。
- **「发送后已发出的消息残留回输入框」（桌面端实测）**：翻转相位会重挂载工厂输出，桌面端
  宿主此刻会把刚发送的文本从会话草稿态恢复回 composer（npm rc.1 环境不复现，属宿主差异）。
  修复：发送确认时投递**残留清理任务**（跨 effect 生存，存 ref），独立 effect 在 3 秒窗口
  内以 120ms 轮询检查 composer——内容与刚发送文本**完全相等**即用 React 兼容方式清空
  （textarea 走 native setter + input 事件，宿主 onChange/草稿态一并清掉；contenteditable
  走 execCommand）。只认完全相等：用户已开始输入新消息（内容不同）绝不会被清。e2e 实测
  注入残留后 ≤500ms 清空；诊断环新增 `composer-residue-clear` 事件可远程取证。

## [0.21.1] — 2026-12-13

### 修复

- **「发消息后新建页与对话内容交叠」（0.21.0 漏掉的滞后窗口）**：首条消息发出、宿主回复
  都已渲染，wire 的 turns/blank 仍在滞后窗口内（桌面上可达数十秒），窗格停留在 hero 相位，
  原生新建页与对话内容上下交叠。修复：NativePane 在 hero 相位每秒检测工厂输出里的**对话
  特征信号**——消息行元素（`data-message-id`/`article`），或「用量 X tok」「已完成，用时」
  文本（只出现在对话内容里，新建页没有）——命中立即翻转相位，不等 wire。
  - 选择器经过两轮真机校准：`[class*="_row"]` 宽选择器会匹配到新建页自己的布局元素
    （空白页被误翻转成 active，真机 e2e 当场抓到），窄选择器单独用又在部分宿主漏检——
    最终为窄选择器 + 特征文本双信号，两头都不误。
  - 活动信号同时是自愈信号：wire 再滞后，相位也始终跟随工厂的实际渲染。

## [0.21.0] — 2026-12-13

### 新增

- **空态新建会话（面板内嵌原生新建页）**：工作区视图的空窗格（「从左侧选择一个会话」引导位）
  新增显眼的 **「新建会话」按钮**（强调色实描大按钮 `.aw-newbtn`，普通 `.aw-btn`
  的 hairline 描边在同色背景上不可见）。点击经 `uiWorkspace.connectWorkspace(wsId)` 创建/复用
  空白会话并直接装入右侧窗格——**窗格按 hero 相位渲染**：`conversation.content` 工厂对 hero
  相位画的就是原生新建页（鲸鱼 logo、工作区下拉、对话模式下拉、composer），与原生「新会话」
  是同一组件的同一状态，只是嵌在面板里、不离开插件。用户在页内选工作区/模式、发出第一条消息
  后，会话不再是 blank，相位自动切回 `active` 变成正常对话视图。
  - 宿主 `connectWorkspace` 实现已核对（0.3.0 源码）：复用工作区第一个空白成员或新建，**没有任何
    导航动作**；该面 0.2.2-rc.1 起就有，仍运行时探测，老宿主/演示模式下按钮不出现，空态退回纯引导。
  - 目标工作区：筛选了具体项目就用该项目的 workspaceRegistry id，全量视图用最活跃的工作区；
    零会话的新用户兜底到 workspaceRegistry 原始行（默认工作区），入口不消失。
  - **修复「新会话界面几秒后自动退出」**：空白会话此前按 `active` 相位渲染，宿主工厂对
    blank + active 画的是不可用态，嵌入探测（2.5s × 3 次无消息行）判定装载失败降级成摘要卡。
    现在 **blank ⇒ hero**（挂起表中的新建会话、宿主标记 blank 的会话、以及 **turns 严格为 0**
    的会话都按 hero 渲染——个别宿主版本对 blank 标志可能缺失或滞后，0 轮次兜底；wire 里冷
    会话 turns 为 null，严格比较不会误伤真实会话），探测在 hero 相位让位；首条消息后相位翻转、
    探测恢复，此时消息行已存在，不会误判。
  - **新建页里的模式选择器**：宿主的 Agent 预设选择器（标准/聊天/极简）只对主视图持有
    （`retainedBy.mainView > 0`）的会话渲染，插件面板的 retain 不计入。hero 相位下插件改用
    宿主的 `mainView` 源持有空白会话——面板激活时主视图必然没在显示会话，不会产生歧义，
    其余读者（窗口标题/提醒/open-in-app）读到的都是这个空白会话；非 hero 会话仍用插件自己的
    源，不影响宿主任何行为。
  - 手动关闭仍在挂起期的窗格会清掉挂起条目，不残留死键。
  - 挂起表（`pendingRef`）豁免窗格修剪并给窗格占位会话对象（stub 过滤会把空白会话挡在列表外），
    并持久化到 localStorage——面板被宿主卸载重挂时保护不丢。转正从严：会话真正有了轮次
    （turns > 0）或窗格关闭时才移出。
  - **连点多个分栏的按钮只出一份新建页**：`connectWorkspace` 的宿主语义是复用工作区已有的
    空白会话且无强制新建面，连点会解析到同一个 id——插件把它挪到点击的槽位（原槽清空），
    「点哪个分栏，新建页就出现在哪个分栏」。
  - **诊断环形缓冲**：窗格生命周期的每次状态变迁（创建/挪移/相位翻转/转正/修剪/僵尸清扫/
    探测降级）留痕最近 80 条，F12 控制台 `__SMX_DEBUG__()` 读取——远程排障时用户复现一次
    即可定位断链。
  - 兼容性：`connectWorkspace` 与 conversation 工厂的 hero 相位在 0.2.2-rc.1 起就有（已对
    0.2.2-rc.5 与 0.3.0-alpha.1/rc.1 包类型逐一核对，零差异）；老宿主上按钮运行时探测自动隐藏。

### 变更

- **交接提示词模板去掉标题校验节与协议版本行**：`v1.md` 删除「§0 先自检」的标题校验节
  与正文顶端的 `# Agent Handoff Protocol · v1` 版本标记（协议版本只在弹窗徽标上标识，
  不占用发给新会话的提示词正文；对照用户原始提示词文件回归原意）。`{{SESSION_TITLE}}`
  占位符随之退役，占位符集合变为 `HANDOFF_ID`/`DATE`，模板哈希 `79af4b52e26f`。
  客户端仍保留 `{{SESSION_TITLE}}` 替换逻辑（兼容旧版本生成的模板与用户自定义模板，
  否则占位符会原样出现在提示词里）。宿主的模板缓存改为 mtime 感知，改模板即时生效。
  弹窗左栏的交接对象卡片、阈值表不受影响（仍随目标会话渲染）。

### 修复

- **「新建会话几秒后自动退出」的第二条根因链**（用户桌面实测复现）：宿主对新会话的
  blank 上报可能缺失/滞后，此时 wire 里会出现一条 blank=false、turns=null 的行——
  此前的挂起转正逻辑看到会话「已入列」就提前撤销了挂起保护，窗格相位掉回 active、
  被嵌入探测当作装载失败拆掉。现在转正从严：**只有会话真正有了轮次（turns > 0）
  才移出挂起保护**（或关闭窗格时清理）；hero 判定也分级处理 turns 缺失（缺失 +
  挂起表 → 维持 hero；缺失 + 非挂起 → 普通会话渲染，不乱套新建页）。
- **「新建会话自动退出」的真正元凶：第二条无保护的窗格修剪路径**（用户诊断环定位）：
  工作区视图里还残留一条早期版本的修剪 effect，用会话列表判断且无挂起保护——新建空白
  被 stub 过滤挡在列表外，每次数据轮询都被它无痕扫掉。已删除该冗余路径，窗格清理收敛到
  根级一处（保护 + 僵尸清扫 + 全套留痕）。此前多轮修复在测试里"通过"而用户桌面持续失败，
  是因为该 effect 在零会话环境早退、测试环境永远踩不到——发版前测试必须覆盖列表非空分支。
- **「发消息后新建页与对话内容交叠」**：首条消息发出、宿主回复都已渲染，wire 的
  turns/blank 仍在滞后窗口内，窗格停留在 hero 相位。现在 NativePane 在 hero 相位检测
  工厂输出里的对话行——出现即翻转相位（空白 hero 页没有消息行元素，不会误触发），比
  wire 快且不受投影滞后影响。
- **僵尸窗格自愈**：挂起保护意外丢失时窗格会卡在「有 id 的空态」——连续两轮既不在
  wire 也不在挂起表的 id 自动丢弃并留痕，窗格回到干净的可点击空态。

## [0.20.0] — 2026-12-12

### 适配（DSH 0.3.0-alpha.1，2026-12-11 发布）

- **投影读取面迁移**：宿主 0.3.0 把 `dsh-session-projection` 的运行时状态管理拆进 SessionData，
  三个旧读面随之变化——`sessionQuery.inspectSession` **移除**、
  `sessionProjectionCache.cachedSnapshot` **移除**（缓存改为给 SessionData 播种的检查点行）、
  `sessionProjections.snapshot` **弃用**（新读面 `getProjections(session | data, keys)`）。
  插件改为统一走 `observeSession(id, { projectionMode: 'all' })`：该入口 0.2.2-rc.1 起就存在，
  活/冷会话同一入口，observation 自带注册表全量客户端键的一致切面，宿主还自带按 revision 的
  prepared 缓存（冷读不再需要插件自己做缓存快路径）。lease 用完必须释放，否则宿主的 prepared
  条目会被钉住。observation 缺投影时（注册表晚挂载等）用 `getProjections(obs.data, keys)` 按
  0.3.0 读面补读；比引擎下限更老的宿主仍走 cachedSnapshot + inspectSession 兜底。
- **会话日志文件发现代号无关化**：目录扫描原先写死 `session.v4.jsonl.zstd`，改为按
  `session.vN.jsonl[.zstd]` 正则取最高代号。0.3.0 仍写 v4（`SESSION_FORMAT_VERSION = 4`，
  已按 `@deepseek-ai/dsh-session@0.3.0-alpha.1` 包源码核对），但宿主将来 bump 到 v5 时
  冷日志统计不再静默失明。
- **`capabilities.sessionReadFace`**：新增诊断字段（`observeSession` | `inspectSession`），
  overview 与 capabilities 两个接口都带，远程排障时能直接核对实际生效的读面。

### 核实（对照 npm 上 0.3.0-alpha.1 真实包源码）

- `@deepseek-ai/dsh-session-query@0.3.0-alpha.1`：`observeSession(sessionId, options)` 返回
  `SessionObservation`（`header / cursor / projections? / data`，`[Symbol.dispose]` 释放）；
  `inspectSession` 已不存在；`listSessions / readSession / readTitle / filterSessions` 不变。
- `@deepseek-ai/dsh-session-projection@0.3.0-alpha.1`：`getProjections(subject, keys)` 为正读面，
  `snapshot` / `snapshotData` 弃用包装；`summaryKeys()` 不变；服务声明 `inject = ['sessionData']`。
- `@deepseek-ai/dsh-session-projection-cache@0.3.0-alpha.1`：`cachedSnapshot` 已移除，只剩
  `checkpointRowsFor(data)` / `checkpointRowsForHeader(header)` 供 SessionData 播种。
- `@deepseek-ai/dsh-session@0.3.0-alpha.1`：`SESSION_FORMAT_VERSION = 4`（无格式升级）；
  `sessions` 服务仍在（`sessionQuery` 注入它）；`SessionOrigin = 'subagent' | 'side' | 'rewind'`
  —— 0.3.0 新增 `'side'`（实验性侧栏对话），这类会话无 `parentSession`、无 cwd，会以
  「未分组」出现在矩阵里，不影响现有分组逻辑。
- `@deepseek-ai/dsh-client-ui-layout@0.3.0-alpha.1`：main 槽 + 面板注册模型不变，客户端半区无需改动。
- 未受影响的破坏性变更：`agent-loop` 工厂方法移除（本插件不创建 Agent，不触碰 `ctx.agents`）。

## [0.19.4] — 2026-12-05

### 修复

- **调休上班的周末被误判为峰时**：`isPeakTime` / `isPeakMinute` 把国务院安排里「调休上班」的 6 个周六/周日当成工作日，这几天的 09:00–12:00、14:00–18:00 被判成峰时。官方规则只按星期几判定——周一至周五（排除法定节假日）才是峰时，**周末一律谷时**，调休上班不改变「这天是周六/周日」的事实。影响：顶栏标签在这 6 天会显示橙色「峰」；没装费用投影、由日志重建分桶时峰时用量被 ×2，费用高估一倍。已删除两张「调休上班周末」表，周末直接判谷。
- **上下文构成把普通用户消息算成注入**：`composeFromEvents` 原先只要 `source.kind` 非空就归 `inject`，而 DSH 会给普通用户消息带 `kind: 'user'`。现与 dsh-context 的 `rr` / `Ee` 对齐：排除 `kind === 'user'`，带 `source.form` 的才归注入。
- **工具定义 token 估算与 dsh-context 不一致**：原先逐个 `JSON.stringify` 累加且没有角色开销，少算数组逗号与 4 token；现改为整体 `JSON.stringify(tools)` 再 `ceil(len/4)+4`。
- **非 DeepSeek 模型的峰时桶被 ×2**：dsh-context 把「非 DeepSeek 提供方」的桶也标成 `peak`，原先 `costOfBuckets` 对所有 `peak` 桶乘 2；现在只对 provider 为 DeepSeek 的峰时桶乘 2，第三方路由一律 1×。
- **「更多」弹窗只能再点一次按钮才关闭**：现在点面板内其它区域、点宿主空白、按 Esc 都会关闭。
- **费用注释「峰时 2 倍」有歧义**：容易被读成「当前费用被乘了 2 倍」。改为「峰时单价为谷时的 2 倍」，明确这是价目口径，不是当前账单的乘数。
- **上下文构成在「只有消息总量」时全记到用户输入**：旧顺序把 `contextBreakdown` 排在日志折叠之前，于是 `messageTokens` 整块记进 `user`，面板显示「用户输入 94.8% / 助手回复 0.0%」，看起来像真实细分。现在优先级改为 `contextTimeline.current` → 日志折叠的七项比例（用 `contextBreakdown` 校准总量）→ 才退到整体计入 user，并标注「消息量未细分」。
- **构成估算对齐 dsh-context 0.90.1**：多块消息改为文本 `trim` 后计长、块间 +2 字符；分类继续按 `kind !== 'user'` 与 `source.form` 判定；工具表仍按整体 `JSON.stringify` + 4。

### 核实

- 官方定价脚注原文：*Off-peak rates are half of the peak rates. Peak hours are 01:00–04:00 and 06:00–10:00 UTC, Monday through Friday, excluding Chinese public holidays. All other hours are off-peak, including weekends and Chinese public holidays in full.* 价目表数值（0.003/0.006、0.15/0.3、0.6/1.2）也正好是 2 倍，「峰时单价为谷时的 2 倍」表述准确。
- dsh-context 0.90.1 的峰谷判定 `$n` 仍只按星期几与时段，不建模法定节假日；其 `contextTimeline.cost` 会暴露分桶，装它时节假日白天费用偏高。插件自身日志重建路径不受影响。

### 已知口径

- 节假日表截至 2026 年；2027 年安排公布后需更新，否则次年落在工作日的节假日会按峰时计。
- 装了 dsh-context 时，其 `contextTimeline.cost` 分桶不建模法定节假日（节假日白天会被标成 `peak`），这部分费用会偏高；插件日志重建路径按本表判定，不受影响。

## [0.19.3] — 2026-12-02

### 新增

- **顶栏峰谷价提醒**：顶栏「多少会话 / 多少需注意」左侧新增一个不可点的状态标签——谷时绿色「谷」、峰时橙色「峰」。鼠标悬停显示当前是谷时价还是峰时价（官方峰时 ×2）、北京时间几点几分、以及距下一次切换还有多久（如「12 小时 50 分后进入峰时」）。30 秒刷新一次，与费用模块共用同一份峰谷判定，不会一处说峰、一处按谷计。深浅主题、中英文均适配。

### 修复

- **会话里的网址 / JSON 链接点击无响应**：原生把 HTTP(S) 链接交给 `openExternalLink`，默认设置下它调 `ctx.sidebarRight.openTab('browser')`；而 `openTab` 和 `openResource` 共用同一个 `require()`，插件面板激活时宿主把右栏的 `onScreen` 会话清掉（`activePanelId !== null` → `show(undefined)`），必然抛 `no session surface is mounted`，React 吞掉异常后表现就是"点了没反应"。
- **修复：链接就地预览，不再把用户踢出插件**：上一版曾在这里自动调 `uiWorkspace.openSession` 切回原生，结果变成"点一下链接插件就没了"。宿主 `RightbarRoot` 的 `visible` 条件写死 `activePanelId === null`，右栏在插件面板激活时框架主动隐藏，所以"留在插件里"和"立刻在原生右栏打开"无法同时成立。现在http(s) 链接在捕获阶段被接住，开插件内的链接预览层；底部「在原生界面打开」由用户主动点，才切回会话并把 browser 标签开进原生右栏，「在外部浏览器打开」同理。带 Ctrl/Cmd/Shift/Alt 的点击完全保留浏览器原生行为。
- **预览层沙箱**：链接预览用 iframe 且只给 `allow-scripts allow-forms allow-downloads`，不给 `allow-same-origin`——插件和宿主同域，同源 + 脚本会让外部页面越过沙箱碰到插件上下文。
- **裸 `dsh-resource://` 链接点击无响应**：原生 Markdown 只对 http(s) 挂 `onClick`，`dsh-resource://` 渲染成没有处理器的 `<a>`，浏览器当未知协议丢掉。现在这类链接在捕获阶段被接住：会话文件进预览层，评审 / 计划 / 子会话等其它资源给一句中英提示和「在原生界面打开」按钮，由用户决定，不自动切面板。
- **行锚点（此前是假功能，已修好）**：旧实现从头到尾没解析地址里的 `:12` / `#L12`，行号留在路径里还会污染扩展名（`a.md:12` 被当成未知类型读不出来）；点击委托也没传行号，滚动去查一个只在代码预览里才存在的 gutter。现在 `claim()` 剥离两种后缀并带出 `line`，纯文本也改走带行号的源码视图，分页读到目标行后再滚过去。
- **其它标签页的死点击**：日程卡片等调 `openTab(kind)` 时同样会撞"没有会话表面"。现在给一个手动「在原生界面打开」按钮，不再自动切面板；卸载后补丁还原。

### 全量排查顺带修掉的旧问题

- **Markdown 危险链接**：自绘预览层没有宿主那层协议过滤，`javascript:` / `data:` / `vbscript:` 能原样进 `href`。现在链接先过协议白名单（只放行 http(s) / mailto / dsh-resource），点击委托再兜一层。
- **列表续行吞块**：列表折行逻辑会把紧随其后的标题、引用、围栏代码、表格并进上一个列表项，整块内容从渲染里消失。现在遇到块级结构就停。
- **表格误判 Setext**：`| a | b |` + `---` 曾被当成表格分隔行，标题渲染不出来。分隔行现在必须也含竖线。
- **根目录相对图片**：`README.md` 里的 `img/a.png` 曾被解析成 `README.m/img/a.png`。
- **「打开所在文件夹」早点击误报**：面板比 remote carrier 先挂载时，`sessionFace()` 不等就绪就把"还没准备好"报成"宿主不支持"。现在与能力检测一样等待。
- **补丁安装竞态**：卸载后 400ms 的重试仍可能打上再也还原不了的补丁；现在有 `disposed` 守卫和重复安装保护。
- **顶栏 Star 被链接拦截接管**：0.19.3 的捕获阶段委托把所有 `http(s)` 链接都送进插件内预览，Star 也中招。插件自身外链现在带 `data-external`，捕获阶段直接放行。
- **上下文构成面板七项全空**：服务端只给 `contextBreakdown`（有 `systemTokens` / `toolsTokens` / `messageTokens`）而不给 `contextTimeline.current` 时，`partsOf()` 直接返回 null，系统提示 / 工具定义等七项全是"—"。现在 breakdown 单独也能算出构成（消息细分不可得时整块记在 user 上，总量按服务端 total 校准）；确实无数据时面板给一句「当前范围暂无上下文构成数据」，不再是一排破折号让人以为坏了。逐字核对：`Composition` / `scope` / `toDto` 与 0.19.2 已发布版完全一致，这个问题不是本轮预览改动引入的。

### 摸排结果

- 宿主共 7 类 `dsh-resource` 协议（`file`、`changes-review`、`forge-changes`、`plan`、`plan-review`、`subagentchat`、`device-pairing`）：`file/session/*` 走预览，其余一律交回原生，不再静默失败。
- 官方 Markdown 渲染器只对 `http:` / `https:` 绑外链处理器；`javascript:` / `data:` / `blob:` 被宿主自己过滤，`mailto:` 等保留浏览器行为，插件不插手。
- 表格渲染（0.19.1 修复）复核仍在：`preview-md-test.mjs` 26/26，含真实文档出表用例。

### 验证

- 新增 `poc/preview-link-test.mjs` 36/36：协议命中、会话号提取、http(s) 就地预览且不切面板、点击所在会话记录、修饰键保留、裸资源路由、非链接/根节点外不拦截、openTab 撞错只开预览层且不调 openNative、其它标签给手动按钮、卸载还原、行锚点与双语提示。真实 Chrome DOM 实测：`opened: []`、`bubbled: 0`、预览收到 URL。
- 新增 `poc/preview-audit-test.mjs` 27/27：全量排查发现的 7 类问题全部有真实函数调用断言（不再只查源码字符串），含两种行锚点、协议白名单、列表吞块、Setext 误判、根目录图片、reveal 等待、补丁竞态。
- 新增 `poc/tariff-test.mjs` 23/23：工作日 08:59/09:00/11:59/12:00/13:59/14:00/17:59/18:00 全部边界、周末全天谷时、周三/周五/周六到下一次切换的跨周计算、顶栏位置、30 秒刷新与卸载清理、双色样式、中英文案。
- 新增 `poc/composition-test.mjs` 7/7：breakdown-only、current-only、两者都缺、空投影、面板无数据提示。
- 回归：`preview-enhance-test.mjs` 42/42、`preview-md-test.mjs` 26/26、`preview-md-fuzz.mjs` 292 份文档零异常、`preview-render-check.mjs` 静态渲染通过、`npm test` 98 断言 + 37/37 用量对账、`npm pack --dry-run` 20 文件。

## [0.19.2] — 2026-12-01

> **本次发版包含此前未正式发布的 0.19.1 全部内容**：npm 与 GitHub 上当前的正式版仍是 `0.19.0`。
> 所以下面把 0.19.1（窗格内文件预览、Markdown 表格补齐等）和 0.19.2（语法着色、打开所在文件夹）
> 一起列出，一次发齐，不漏项。

### 新增

- **窗格里点文件链接：就地预览**（原 0.19.1）：此前点链接报 `sidebarRight: no session surface is mounted`——插件占了整块主列，原生右栏没有挂载，那条路径必然失败。现在由面板自己接住 `dsh-resource://file/...`，弹居中预览层，Esc / 右上角 × / 点遮罩都能关。数据走宿主 `remote.workspaceFiles`，与原生预览同一端点、同样按会话鉴权，插件不拼路径、不读盘。
- **按文件类型选渲染器**（原 0.19.1）：Markdown 排版、代码带行号、图片原样、PDF 用 Chromium 内置阅读器、HTML 无脚本沙箱；Word / Excel / PPT 等二进制、超限文件、被移动或删除的文件不再显示宿主英文报错，改为一句人话，并保留「在原生界面打开」。
- **代码语法着色**（0.19.2）：代码文件与 Markdown 围栏代码按语言着色。配色复用宿主 shiki 的 `--shiki-token-*` 变量（深浅随主题）；变量缺失时退回主题自己的 `--dsw-alias-*` 语义色，第三方主题也不会拿错深浅。覆盖 JS/TS/JSX、Python、JSON、CSS、HTML/XML、Shell、SQL、YAML/TOML、C 家族、PHP、Ruby、Lua、GraphQL、LaTeX，以及 ```javascript / ```Python 等完整名与大小写别名；自实现逐行扫描器，不引依赖，行号严格对齐。
- **「打开所在文件夹」**（0.19.2）：底栏在「在原生界面打开」左侧新增按钮，调 `remote.session.openWorkspacePath({ path, action: 'reveal' })` 在文件管理器里定位文件。优先用读取结果里的绝对路径；网页端 / 精简宿主经 `canOpenWorkspacePath()` 检测后收起按钮，老宿主只挂整个 remote carrier 也能取到 namespace；失败给中英提示，不静默。

### 修复

- **Markdown 表格与排版补齐**（原 0.19.1）：GFM 表格（含对齐、`\|` 转义、单元格行内样式，样式对齐原生：仅横线、无斑马纹）、任务列表、一层嵌套、Setext 标题、删除线、软/硬换行、`~~~` 围栏、文首 frontmatter 字段卡片、文内相对图片；CRLF 行尾此前让标题失配，已归一化。
- **「在原生界面打开」真能到位**（原 0.19.1）：先切回原生会话，等右栏会话表面挂上，再把文件开进原生标签页；按拍重试并确认接住。
- **编码与内存卫生**（原 0.19.1 + 0.19.2）：HTML 按 UTF-8 / GBK 解码后走 `srcdoc` 而非 blob，避免乱码；blob URL 与提示定时器都在卸载时清理；预览按地址换 key，切文件不串状态。

### 已知差异

- 数学公式（KaTeX）、Mermaid 图与脚注仍按原文显示；Office 类文档走「在原生界面打开」。

### 验证

- `poc/preview-enhance-test.mjs` 42/42：token 分类、跨行块注释、行号对齐、完整语言名与大小写别名、未知语言退化、百万字符行线性耗时、按钮契约（位置 / 参数 / 绝对路径 / 老宿主 carrier 兜底 / 网页端收起 / 失败提示 / 定时器清理）、9 个 shiki 变量与主题感知 fallback。
- 既有回归：`preview-md-test.mjs` 26/26、`preview-md-fuzz.mjs` 289 份文档零异常、`npm test` 98 断言 + 37/37 用量对账全部通过；静态渲染截图确认 JS / Python / C++ 着色可见。

## [0.19.1] — 2026-11-30

### 修复

- **窗格里点文件链接没反应**（`sidebarRight: no session surface is mounted`）：插件占了整块主列，原生的右侧栏没有挂载，宿主那条打开文件的路径必然失败。现在文件地址由面板自己接住，弹出居中预览层，Esc、右上角 ×、点遮罩都能关。
- 预览层直接调宿主的 `remote.workspaceFiles`（和原生预览同一条端点、同样按会话鉴权），因此不需要自己拼路径、不碰文件系统：Markdown 排版渲染、代码带行号、图片原样、PDF 用 Chromium 内置阅读器、HTML 走无脚本沙箱。
- Markdown 覆盖补齐：**GFM 表格**（含 `:--` / `:-:` / `--:` 对齐、`\|` 转义、单元格内行内样式，样式对齐原生：仅横向分隔线、表头浅底）、任务列表复选框、一层嵌套列表、Setext 标题、删除线、硬换行与软换行区分、`~~~` 围栏、文首 YAML frontmatter 字段卡片；文档内的相对路径图片按文件位置解析并经同一端点读取。
- 已知仍与原生有差异：代码块无语法着色，数学公式（KaTeX）、Mermaid 图与脚注按原文显示。
- 二进制文件（Word / Excel / PPT 等）、超出大小上限的文件、已被移动或删除的文件，不再显示宿主的技术报错，改为一句人话，并保留「在原生界面打开」。
- 「在原生界面打开」现在真的能到位：先切回原生会话，等右栏的会话表面挂上，再把文件开进原生标签页；切换与挂载不在同一拍，所以按拍重试并确认接住。
- CRLF 文本的 Markdown 标题此前不渲染（JS 的 `.` 不匹配 `\r`），已归一化行尾。
- 清理上一轮留下的探针与走不通的 `rightbar.session` 渲染代码。

## [0.19.0] — 2026-11-24

### 新增

**更新提示**

- 打开面板时查一次，此后每 6 小时一次；宿主侧 6 小时缓存、失败静默，`DSH_SESSION_MATRIX_UPDATE_CHECK=off` 可完全关闭。
- 有新版本时顶栏出现 `vX ↑`，点击直接打开插件详情页（可在那里点更新）；不支持该导航的旧宿主回退到 Releases 页。

**Star 入口**

- 顶栏常驻 ☆，点击打开仓库；首次成功复制交接提示词后，在提示条末尾出现一次「给个 Star」，之后不再打扰。

**更多菜单**

- 当前版本与更新状态、每日预算（人民币，超过后预估费用变黄）、复制诊断信息、再看一次新手引导。

**新手引导**

- 六步遮罩式引导：压暗其余区域、挖洞高亮目标控件、旁边一张讲解卡——视图切换 → 会话列表 → 分栏 → 会话数与提醒 → 交接提示词 → 更多与 Star。
- 目标不存在或被窄屏隐藏时自动跳过；面板缩放时每 400ms 重算位置，高亮框不会错位。
- 只能「跳过 / 完成 / Esc」结束，点击遮罩空白处不会关闭；首次进入自动开始，之后可在「更多」重看。

**顶栏与信息**

- 去掉「活跃」「平均占用」，并入会话数 tooltip；搜索框移入筛选行，两个视图的结构统一。
- 峰时徽标「峰时 ×2」（北京时间工作日 09:00–12:00、14:00–18:00），tooltip 说明计费口径。
- 窄面板自适应：视图页签与统计不可压缩、标题可省略，760/640px 两档隐藏次要项；实测 480–800px 宽度下均为单行、零溢出。

**语言**

- 主界面跟随宿主语言（中 / 英）：视图页签、会话数 / 需注意、分栏计数、分栏 / 减栏、交接按钮等；深度 tooltip 仍为中文（v1 边界）。

### 修复

- **桌面客户端窗格只显示骨架、加载不出历史**：桌面宿主把消息流的装载收进了引用声明的 facet——`sessions.retain(id, { source, facets: { conversation: true } })`。此前只传 `source`，拿到的是「占位」句柄：骨架画得出来，历史消息永远不装载（表现为一直「加载更早」/「无法加载聊天记录」）。已补 facet，并交回原始句柄给会话组件；兜底判据收紧为「出现『加载更早』且消息行数为 0」、连续三次才降级，短会话不再被误判。
- **会话标题显示「未命名会话」**：新版宿主把投影包成 `{ ver, seq, val }`，已统一解包；未打开的会话改走宿主的投影缓存（`sessionProjectionCache.cachedSnapshot`）读取。
- **深浅两套主题的小字对比度**：caption 档小字在白底仅 2.1:1、深色 3.3–4.3:1。栏数、需注意、未选中页签、会话行第二行、筛选计数、缩放数值、tooltip 正文统一提一档；「需注意」与主文字色混合。实测自绘界面在深、浅两套下均 0 处低于 WCAG AA。
- **脉络图两处显示问题**：工作台根节点不再显示「未命名会话」；子代理标签按画布真实缩放折算间距（ResizeObserver），聚焦某个会话时同样避让，不再叠字。
- **中文界面「减少一栏」只剩图标**：中文词典缺键，补回后工具栏恢复「1 / 2 栏　分栏　减少一栏」。
- **复制诊断信息在桌面壳不可用**：剪贴板被权限拒绝后只报失败。改为 clipboard → execCommand，两者都不可用时弹出可选文本面板。
- **英文界面从未生效**：`getLocale()` 返回快照对象而非字符串，改为读取 `.active`。

### 改进

- 星标、刷新、需注意、分栏 / 减栏的悬浮提示改为即时显示（0 秒延迟、80ms 淡入），不再是原生 `title` 约 1 秒的等待；去掉 `title` 后补齐 `aria-label`。

## [0.18.5] — 2026-11-20

### 改进：GitHub Release 正文从 CHANGELOG 抽取

- publish 工作流的 Release 步骤改用 `--notes-file`：从 CHANGELOG.md 抽取当前版本的条目作为正文（`--generate-notes` 在单人 commit 历史下会产出空正文）；抽取为空时回退为 CHANGELOG 链接。
- 同版本 Release 已存在时保持幂等跳过。

## [0.18.4] — 2026-11-20

### 修复

- 压缩点说明的 tooltip 清除最后一个第三方插件名，改为「DSH 宿主自身的压缩点算法」。全库引号字符串复扫无其它插件名。
- publish 工作流自动建 GitHub Release（`contents: write` + `gh release create --generate-notes`，已存在的 Release 幂等跳过）——tag 一推，Release 不再依赖人工补建。
- CHANGELOG 结构整理：版本严格倒序；0.18.0（未发布）并入 0.18.1 说明；0.18.1 的守卫描述恢复完整标识符。

## [0.18.3] — 2026-11-19

### 修复：界面文案彻底去插件名

- 构成估算的提示语不再提及任何其它插件：页脚小字改为「估算：N 个会话构成为日志折算 · 仅供定位」，tooltip 注明「仅供定位参考，不作对账依据」。本插件对外呈现为零依赖，致谢仅在 README。

## [0.18.2] — 2026-11-19

### 修复：估算数据的如实标注（避免误解）

- 无投影时七项构成来自自算折叠（锚定核心投影的 prompt 总量）——新增 `partsSource: composed` 标记：构成模块页脚显示「估算 · 仅供定位」小字，会话 tooltip 注明「不作对账依据」，投影可用时自动切回。

- `contextSource` 与 `partsSource` 分离：前者描述总量来源（核心 contextPressure），后者描述构成来源——新装环境下两者本就不同。

## [0.18.1] — 2026-11-19

### 去依赖 + 五项体验修复（0.18.0 因 CI 用例失败未发布，改号 0.18.1）

**上下文构成自算（零依赖）**：自实现构成引擎——按事件类型与 source.kind 折叠出 system/tools/user/inject/skill/assistant/tool 七项，工具定义取自 request/header，窗口与输出预留取自 request/context；无投影时面板自动回退。无投影环境下七项构成、压缩点、占用率全部可算。

- 默认分栏 4 → 2；减栏按钮改为「− 减少一栏」文字按钮。
- 顶栏不再换行：nowrap + 容器查询在 1240/1040px 两档折叠次要元素。
- 三模块（构成/概览/详情）之间加拖拽分隔条，比例持久化。
- 字号整体上调（10-11px → 12-13px，构成模块 13px 对齐原生）；主读取区颜色 tertiary → secondary。

- 【修复】无投影且日志为空时会话的 `total` 被误报为 0（应保持 null）——`positive()` 守卫修正；`contextSource` 增加 `composed` 标记。

测试新增 compose.test.mjs（7 项）；全量 141 项通过。运行时验证：2 栏默认、拖拽手柄、单行顶栏、13px 字号、无崩溃。

## [0.17.6] — 2026-11-19

### 修复：工作台渲染崩溃（0.17.2 引入的回归）

- **症状**：打开工作台面板显示「这一块渲染失败了：allSessions is not defined」。0.17.2 的窗格剪枝修复在调用处误用了未定义的简写属性，所有 0.17.2–0.17.5 用户打开工作台即触发（已装用户若未重启宿主则仍跑旧 bundle，所以不易察觉；新装用户必现）。

- **修复**：调用处改为传入全量会话列表（allSessions: sessions）。

- **流程改进**：本次起用「隔离宿主 + 无头浏览器真实渲染」作为发布前自测步骤——正是这个此前被跳过的步骤本可以拦住该回归。

## [0.17.5] — 2026-11-19

### 加固：费用估算的防御性处理（费用代码全量审计）

- **畸形费用桶不再产生 NaN**：宿主投影形状异常时（桶不是对象、字段是负值/非数字），按 0 处理——一个 NaN 之前会污染整个子树的聚合费用。

- **缓存写入（cacheWrite）计价修正**：DeepSeek 没有独立的缓存写入价（写入按未命中价计）；此前代码按命中价计（差 50 倍）。经查整个宿主源码从未发出过该字段（现状无影响），但修正后语义正确且对可能发出该字段的第三方 provider 也成立（models.dev 回退路径维持其 write 价）。

- 客户端聚合层加 Number.isFinite 守卫（双层防御）。新增 cost-buckets.test.mjs（6 项）。

## [0.17.4] — 2026-11-19

### 修复：法定节假日计费口径

- **节假日误算峰时。** DeepSeek 官方规则：法定节假日全天按谷时计费（周末与节假日全天价格减半）。此前实现不建模节假日——节假日的工作日白天被多算一倍峰时费用。

- 内置国务院办公厅 2026 年放假安排（gov.cn，2025-11-04）：元旦/春节/清明/劳动节/端午/中秋/国庆全天谷时；**调休上班的周六周日按工作日计峰时**（此前会把这 6 天误算成谷时，少算）。

- 表格覆盖 2026 全年，2027 年安排公布后需更新内置表（源码内有标记）。测试新增 6 项日历用例。

## [0.17.3] — 2026-11-19

### 文档与元数据（功能无变化）

- README 中英文介绍改为「全景控制台」口径：四格原生会话并行、神经链路看清主子 Agent、压缩前交接。
- 更新 npm description 与 keywords，补 `context-rot` / `compaction-count` / `handoff-protocol` 等搜索词。
- 修正 llms.txt 里过时的压缩点公式（旧估算式 → 与官方 dsh-compaction-basic 一致）与费用口径描述。
- 交接弹窗截图更新到 0.17.2 界面；README 顶部加官方介绍帖与英文文章的交叉链接。


## [0.17.2] — 2026-11-19

### 修复（全量功能审计，见 docs/33）

- **窗格会被筛选条件清空**：窗格剪枝此前依据过滤后的会话列表——搜索或切项目范围时，不在范围内的会话所在窗格被错误清空。现在剪枝只依据全量会话集合，筛选只影响列表显示。

- **节假日说明与实现矛盾**：文档声称峰时「节假日除外」，实现未建模节假日。文案改为如实声明；素材文档同步标注「宣传时不要说节假日除外」。

- 时钟偏移守卫：压缩时间戳在未来时不再享受新鲜度豁免。

## [0.17.1] — 2026-11-19

### 修复

- **压缩计数漏掉了剪枝型压缩。** DSH 有两种压缩：全量压缩（写检查点）和剪枝型压缩（compaction/prune，把旧的工具结果剪掉，不写检查点）。此前只数了前者——一个剪枝 11 次、全量 1 次的会话显示「已压缩 1 次」。

- 现在  = 全量 + 剪枝，并新增  /  字段区分构成。判定矩阵、首次接近、新鲜度豁免全部使用合并次数。

- 交接弹窗「为什么建议交接」文案重写为面向用户的白话说明（2 次超量 / 3 次劣化的经验值）。

- 测试新增纯剪枝会话与构成断言（14 项矩阵用例）。

## [0.17.0] — 2026-11-19

### 新增：压缩次数纳入交接预警

- **预警不再是单指标**。占用率决定「何时压缩」；压缩次数决定「是否值得交接」。DSH 每次压缩都会在会话日志写入 compact-checkpoint 检查点（真实日志验证：9/6/3/1/1 次），插件现在逐会话统计。

- 判定矩阵：0 次压缩 + 达临界 → 「首次接近」（历史完整，不推交接）；1–2 次 + 达临界 → 「临界，建议交接」；≥3 次 + 过注意线 → 升级临界（社区共识：两次压缩即范围失控）。

- 刚压缩完 10 分钟内摘要最新鲜，提示自动降半级；日志未解析到的会话如实显示「压缩次数未知」。

- 交接弹窗「为什么建议交接」按两条线重写；交接目标卡片与窗格风险提示带上压缩次数。

- 新增 test/risk-matrix.test.mjs（13 项判定矩阵用例）；全量 105 项通过。

## [0.16.6] — 2026-11-17

### 修复
- **手动触发可以绕过 tag 直接发布。** 旧工作流的 `workflow_dispatch` 只要发现版本未被占用就会走到发布步骤。
  现在发布必须同时满足：ref 是 tag、版本未被占用、且（tag push 或手动运行时显式输入 `publish_confirm=publish`）。
  分支上的手动运行只跑测试，永不发布。
- **Zstd 帧不再靠魔数猜边界。** 改为按 RFC 8878 走描述符 → 块头 → 块体 → 校验和。
  压缩块内部出现魔数不会被误切；帧结束位置必须落在「文件末尾」或「下一个魔数」上，否则判为损坏——
  这一条专门用来抓「中间被截断、块头多算几个字节吃进下一帧」的情况。
  截断帧与损坏帧都不计入统计，只有结构完整、声明长度与实际输出一致的帧才算。
- **单文件超预算仍整读。** 新增 `logMaxFileBytes`（默认 32 MB）硬上限；软预算改为读前判断，
  放不下就跳过、让更小的文件先跑；跳过的会话记入 `oversize` 集合并通过 capabilities 的
  `oversizeSessions` 暴露，不再假装数据完整。

### 测试
- 新增 `usage-reconcile.test.mjs`：4 段脱敏真实会话 + DSH 自算总量，CI 每次真跑对账
  （此前 `usage-vs-projection` 在 CI 里因无本地数据被跳过，CI 实际只验了 56 条）。
- 新增帧结构用例：块内魔数、声明长度不符、中间截断。

## [0.16.5] — 2026-11-17

### 变更
- 新增 `prepublishOnly: npm test`：任何一次 `npm publish` 之前都先跑完整测试，防手滑。
- 本版用于验证 OIDC 信任发布：GitHub Actions 打标签后自行测试并发布，不使用任何长期 token。

## [0.16.4] — 2026-11-17

### 修复
- **进入工作区不再自动占用一个窗格。** 旧逻辑把「四格全空」当成待填充状态，一进来就把最忙的会话
  塞进第一格，于是「全部空着、由用户自己选」这个状态永远到不了。
- 首次进入的默认布局改为 2×2 四格全空，每格提示「从左侧选择一个会话」。
- 点选一个会话只填当格，其余保持空（实测 `[session-…, null, null, null]`）。

### 变更
- 自动发布工作流增加 `vars.PUBLISH_ENABLED` 开关：npm 侧还没配置信任发布者时，打标签不会亮红灯。

## [0.16.3] — 2026-11-17

### 发布
- **首次发布到 npm**：`dsh-session-matrix@0.16.2` 于 2026-11-17 12:48（北京时间）上线，
  registry 的 `latest` 指向它。0.16.3 只是修正包内 README 的上架状态。
- README 徽章从 release 切回 npm，删除「尚未发布」的说明。
- 仓库 Website 指向 npm 包页面。

## [0.16.2] — 2026-11-17

### 修复
- README 顶部的 npm 徽章显示 `package not found`（包尚未上架），改为 release 徽章；安装段加一行上架状态说明。
- 五张截图从 3071px 缩到 1200px：`docs/` 从 3.1 MB 降到 1.3 MB，页首加载明显变快。

### 测试
- 新增安全不变量用例：`connection` 缺失时必须**一个路由都不注册**（防止回退成无鉴权路由）。
  `host.test.mjs` 现 36 条。

## [0.16.1] — 2026-11-17

### 修复
- **峰谷时间戳与文档不符。** 顶层 `usage` 存在时，`usageOfEvent()` 返回的是结算事件时间，而不是 usage
  分片自己的时间。数值仍取顶层，时间戳改为**始终优先分片 `record.time`**，无分片才回退。
  真实日志 5,456 个结算事件的 usage 分片数量只出现 0 或 1，故规则定为「取唯一分片；若出现多个取最后一个」。
- **revision 缓存违反语义。** 旧实现会对「增长 < 256 KB 且 60 秒内」的 revision 变化返回旧值。
  现在 revision 相同才命中，变了必须重读；成本改由每轮预算与 `inflightSplits` 并发合并控制。
- **Persistence 没真正独立。** 之前先要求 zstd、先建文件索引，才轮到 persistence。现在拆成两阶段：
  阶段 1 只走 `stat/open/read`（不碰 zlib、不建索引），阶段 2 才回退到文件扫描。

### 变更
- `files` 加入 `test/`：此前 `npm test` 在白名单外，发布包内无法运行。
- `v0.16.0` 标签前移到包含审计报告的 commit，main / tag / Release 现在同 SHA。

### 测试
- `host` 35 条（新增 3 条 revision 语义 + 1 条无索引读取）、`usage-split` 20 条（新增 4 条边界 + 1 条多分片）、
  对账 37/37 全部重跑。

## [0.16.0] — 2026-11-17

### 安全（破坏性）
- **三个路由改走 `ctx.connection.fetch.register()`。** 之前注册在 web server 上，exact 路由先于
  `/api` 前缀匹配，绕过了 Connection 的 `admit()`，无 token 也能读到会话标题、项目与用量。
  现在由 Connection 统一认证，`inject` 增加 `connection`。
- 移除无鉴权回退：`connection` 缺失时路由**不注册**，面板接口不可用。宁可坏，不可漏。
- 实测：无 token 401、错 token 401、带 cookie 200、不可信 Host/Origin 403、卸载后 404，三条路由都测了。

### 修复
- **漏算失败与重试请求。** `assistant/attempt` 只在 `stream` 里带 usage，之前完全没读；
  `assistant/message` 的顶层 `usage` 缺失时也没兜底。现在两者都读，一个 settlement 只记一次，
  峰谷按 usage 分片自身的时间判断，`reasoningTokens` 不重复累加。
- 与 DSH 自算的 `tokenUsage.totals` 对账：**37/37 个会话完全一致**。

### 新增
- 历史读取优先走 `sessionPersistence`：`stat().revision` 做缓存键，`open(id,'read')` 拿到的是
  已解析事件，不再解压 zstd；文件扫描降级为回退路径。两条路径实测都收敛到同一金额（¥98.29）。

### 测试
- `usage-split` 16 条（峰时边界、多帧、截断、损坏、attempt、重试、分片时间、缓存桶）。
- `usage-vs-projection` 37/37 对账；`host` 31 条。

## [0.15.3] — 2026-11-17

### 修复
- **Client 与 Host 各算一套压缩点。** Host 已改为 `window − output − 4096`，Client 还留着
  `COMPACT_RATIO = 0.8` / `COMPACT_HEADROOM = 65536`，于是图谱颜色、Tooltip 与 DTO 的
  `compactRatio` 对不上。现在 Client 只消费 `compactTokens` / `compactRatio` / `compactRetain` /
  `risk`，Host 新增 `compactRetain` 字段；旧公式与常量整段删除。
- 悬浮提示里「窗口×0.8 与 64K 余量取小」的说明改为「窗口 − 输出预留 − 4K 余量」，与
  `dsh-compaction-basic` 一致。
- `usage-split`：负数与 `NaN` 不再参与求和。

### 新增
- `test/usage-split.test.mjs`：10 条用例覆盖峰时边界（09:00 / 12:00 / 14:00 / 18:00、周末）、
  时间戳单位、多帧、截断帧、损坏帧、缺 usage、脏数据。`npm test` 现在跑两个文件。
- 用例锁死「Client 不得再定义压缩常量」，防止两份公式再次分叉。

### 变更
- 日志解析增加增长门槛：活跃会话在 60 秒内、增长不足 256KB 时不重新全量解压。
- 损坏帧不再中断整份日志，跳过该候选继续扫描后面的帧。

## [0.15.2] — 2026-11-17

### 文档
- 贡献者名单改用 all-contributors 规范（`.all-contributorsrc` + README 头像表），补上
  bowenliang123 / dsh-context 作为思路与数据口径来源。
- `llms.txt` 与 `locale/en.json` 里最后一处 `Agent Flow` 统一为 `Agent Graph`。

## [0.15.1] — 2026-11-17

### 修复
- 压缩点改为照搬 `dsh-compaction-basic`：`window − 预留输出 − headroomTokens(4096)`。
  原来的 `min(window × 80%, window − output − 64K)` 会提前预警，1M/256K 的会话从 69.3% 修正为 75.2%。
- 费用提示改为按来源区分：从日志分桶的显示金额，只有总量时显示 `≈` 前缀并在 tooltip 说明是估算。

### 变更
- 文件头与关键词清理：移除 `Agent Workspace` 旧名与 `agent-workspace` 关键词；
  `storages/agent-workspace/` 路径与 `aw.*` 键保持不变。
- 模块名「会话矩阵」改为「会话概览」，避免与产品名重名。
- 新增用例：压缩点必须等于 `window − maxOutput − 4096`。

## [0.15.0] — 2026-11-17

### 新增
- **从会话日志重建峰谷用量**。核心 `tokenUsage` 只有总量、没有时间轴；日志里每条 `assistant/message`
  都带 `time` 与 `usage`，插件逐帧解压（zstd 帧按魔数扫描）后按北京时间工作日 09:00–12:00、
  14:00–18:00 分桶。没装 dsh-context 时费用不再靠估算。
- 解析按预算分摊：每次采集最多 6 个文件 / 8MB，按文件大小升序；结果按 (mtime, size) 缓存，文件变化才重解析。
- 新增 `costSource` 字段（`projection` / `log` / `totals`），以及 `peakFromLogs`、`logBudget`、
  `logBudgetBytes` 配置。

### 验证
- 无 dsh-context 环境：33 个会话全部从 `totals` 收敛到 `log`，总额 ¥90.75 → ¥98.29；
  同环境装它时为 ¥100.80（差异来自归档会话）。
- 采集耗时：首屏 2.7s（冷投影），收敛期单次最高 1.5s，稳态 30ms。

## [0.14.6] — 2026-11-17

### 新增
- 配置项 `peakFactor`（默认 `1`）：没有峰谷分桶时用来调整费用估算，`1.5` 表示假设一半用量发生在峰时。有 dsh-context 的分桶时该值不生效。

## [0.14.5] — 2026-11-17

### 修复
- **不再依赖 dsh-context**。核心 `tokenUsage` 投影的值以 `{ver,seq,val}` 包装返回，之前没有解包，
  导致没装 dsh-context 时用量与费用全空。现在解包后四个 token 桶都能读，费用按谷时价估算；
  装了 dsh-context 仍走它的峰谷分桶，价格更准。
- 计价改用回退后的模型名（`modelSelection`），不再要求 `contextTimeline` 存在。

### 文档
- README 增加「贡献者」一节，写明 dsh-context 的参考价值；新增测试覆盖包装形状的投影值。

## [0.14.4] — 2026-11-17

### 修复
- 未安装 dsh-context 时，侧栏与脉络里所有会话的模型名都是空：现在回退到核心的 `modelSelection` 投影，并把该投影加入请求列表。

### 文档
- 说明费用数字依赖 dsh-context 的用量投影；没装它时费用为空，其余功能正常。

## [0.14.3] — 2026-11-17

### 新增
- `/api/session-matrix/capabilities` 返回 `pluginVersion`，安装后可直接从 HTTP 确认装的是哪个版本，issue 里也能对上号。

## [0.14.2] — 2026-11-17

### 文档
- README 改为按入口组织：入口与视图 → 工作区 → 智能体脉络 → 上下文监控 → 交接 → 费用，
  每个能力一个小节，配仓库内截图。
- 增加与 `dsh-context` 的关系说明：同一套人民币换算与峰时倍率，费用可对账；职责互补。
- 英文说明收进折叠块，中文为正文。
- 新增 `AGENTS.md`（给编码 Agent 的仓库约束）、`CONTRIBUTING.md`、`llms.txt`、Issue/PR 模板、CI。

### 修复
- 侧栏入口显示为 `agent-workspace`（缺 `label`）：现在显示「会话矩阵工作台」。
- 刷新按钮点击后无反馈：加入忙碌状态、图标旋转、请求期间禁用，并保底 420ms 可见。
- 交接弹窗中两段结论加粗并加左侧强调条。

### 变更
- 视图「运行图谱」更名为「智能体脉络」。
- **归档会话不再显示**，与原生侧栏一致；归档集合读自 `storages/workspace.json`。
- 包名 `agent-workspace` → `dsh-session-matrix`，路由前缀改为 `/api/session-matrix/*`；
  `aw.*` 持久化前缀保留，旧布局无需迁移。

### 修复（更早）
- 交接弹窗变量名错误导致整个主面板空白（已加错误边界）。
- 被删除的会话会把窗格永久卡在「选一个会话」。
- 单个会话异常会让整次采集失败、面板停止更新。

## [0.13.0] — 2026-11-16

### 新增
- 上下文构成、累计用量与费用、会话矩阵三块模块。
- 智能体脉络的矩形分层布局，节点按压缩风险着色。

## [0.12.0] — 2026-11-16

### 新增
- 1–4 格原生会话窗格、可拖动的分隔线、按会话记住的缩放。
- 通用交接提示词与 `HANDOFF-*.md` 协议 v1。
