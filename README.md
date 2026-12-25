<p align="center">
  <img src="./icon.svg" width="76" alt="Session Matrix icon">
</p>

<h1 align="center">DSH Session Matrix</h1>

<p align="center"><b>会话矩阵工作台</b> — 给 DeepSeek Harness 的多智能体、多会话工作台：面板内一键新建会话 · 并行窗格 · 峰谷价提醒 · 上下文压缩预警（已适配 DSH 0.3.0）</p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-session-matrix"><img src="https://img.shields.io/npm/v/dsh-session-matrix?label=npm&color=blue" alt="npm"></a>
  <a href="https://github.com/Wanqiu12345/dsh-session-matrix/actions/workflows/ci.yml"><img src="https://github.com/Wanqiu12345/dsh-session-matrix/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT"></a>
  <a href="https://dsh.market/"><img src="https://raw.githubusercontent.com/2BingLing/dsh-market/master/assets/readme/badge-listed-zh.svg" alt="DSH Market"></a>
  <img src="https://img.shields.io/badge/DSH-0.2.2--rc.1%2B%20%2F%200.3.x%20%2F%200.4.0--alpha.1-8a2be2" alt="DSH 0.2.2-rc.1+ / 0.3.x / 0.4.0-alpha.1">
  <img src="https://img.shields.io/badge/runtime%20deps-0-brightgreen" alt="no runtime deps">
</p>

<p align="center">
一个多 Agent 会话的<b>全景控制台</b>：原生会话并排（默认两栏，最多四格），同时盯住多个会话与子代理并行跑任务，<br>
一张神经链路图看清主 Agent 与子代理的关系，在上下文压缩、细节丢失之前把工作交出去。
</p>

<p align="center">
  <a href="#install"><b>安装</b></a> ·
  <a href="#workspace"><b>工作区</b></a> ·
  <a href="#preview"><b>文件预览</b></a> ·
  <a href="#graph"><b>智能体脉络</b></a> ·
  <a href="#handoff"><b>交接</b></a> ·
  <a href="#vs-context"><b>与 dsh-context</b></a>
</p>

<p align="center">
  <a href="https://github.com/deepseek-ai/deepseek-harness/discussions/13786"><b>官方社区介绍帖</b></a> ·
  <a href="https://dev.to/wanqiu12345/running-four-ai-sessions-at-once-with-a-live-agent-graph-and-context-compaction-warnings-319"><b>英文介绍文章</b></a>
</p>

![从左侧入口进入会话矩阵：两栏各自运行真实对话，切到智能体脉络可悬停查看每个会话的占用](./docs/00-demo.gif)

---

## 这个插件提供什么

装完只多一个入口：左侧面板多一行「会话矩阵工作台」，不往对话流里插任何内容。

点进去是插件自己的界面：

| 面板里 | 你得到什么 |
|:--|:--|
| **顶部两个标签** | `工作区`（原生会话，默认两栏）· `智能体脉络`（主子 Agent 神经链路） |
| **右上角** | 一个 **通用交接提示词** 按钮。旁边的小圆点在会话达到「注意」或「建议交接」时点亮 |
| **会话里的文件路径** | 点一下就地预览，不用切去原生右栏（0.19.2 起，详见 [文件预览](#preview)） |
| **空窗格的「新建会话」** | 面板内嵌原生新建页，点哪个分栏就落在哪个分栏，全程不离开插件（0.21.0 起，详见 [工作区](#workspace)） |
| **KV 缓存过期提示** | 分栏头部一行小徽标：距上次真人请求超过保留窗口（Agent 约 3 天 / Chat 约 7 天，按会话预设区分）时出现，悬停解释官方口径（缓存几小时到几天自动清空、无固定 TTL）并提示超期续聊大概率按缓存未命中重新计费；发消息后自动消失（0.21.4 起） |

面板里能同时看几个会话在跑、子代理挂在谁下面、谁快到压缩点。不改 DSH 核心代码，只用公开的 Cordis 服务与 slot 扩展点。

### 顶栏上的其他入口

- **峰谷价提醒**：会话数左侧一个不可点的小标签——谷时绿色「谷」、峰时橙色「峰」。悬停显示当前时价、北京时间、距下一次切换还有多久，30 秒刷新一次。口径按 DeepSeek 官方价目表：工作日 09:00–12:00、14:00–18:00（北京时间）为峰时，峰时单价是谷时的 2 倍；**周末与法定节假日全天按谷时计**，调休上班不改变「这天是周六/周日」；内置国务院办公厅 2026–2027 年正式放假安排（2027 按国办发明电〔2026〕10号）。日历未覆盖的年份会显示「数据不完整」提示，不会静默按普通工作日给出看似准确的费用估算。多个窗格并行时，瞟一眼就知道现在按哪个价计费、该不该把大任务放到谷时跑。它和费用模块同一张表、同一份判定。
- **更新提示**：检测到新版本时出现 `vX ↑`，点击直接打开插件详情页（在那里点更新）；不支持该导航的旧宿主回退到 Releases 页。
- **☆**：打开 GitHub 仓库。首次成功复制交接提示词后，会顺带提示一次「给个 Star」。
- **更多（⋯）**：当前版本与更新状态、每日预算（人民币，超出后预估费用变黄）、复制诊断信息、再看一次新手引导。
- 星标、刷新、需注意等位置的悬浮提示**即时出现**，不用等系统默认的约 1 秒。

### 第一次打开

会自动开始六步引导：高亮视图切换、会话列表、分栏、会话数与提醒、交接提示词、更多菜单，逐步说明每个控件是做什么的。
可随时点「跳过」或按 `Esc` 结束；之后在「更多」里可以重看。

<a id="workspace"></a>

## 工作区：1–4 格原生会话

这是主战场：**默认两栏，最多四格**原生对话窗格并排，每格都能**直接打字发消息**（子代理窗格只读），
不是一个只能看的截图墙。左侧是会话列表，按项目分组；子代理折叠在所属主会话下。
**归档会话不显示**——和原生侧栏一致，你在原生侧取消归档，这里下一次刷新就回来了。

右侧窗格按格数自动排版：

| 格数 | 布局 | 适合 |
|:--:|:--|:--|
| **1** | 单格铺满 | 专心做一件事 |
| **2** | 左右两列 | 对照两份输出，或主会话 + 子代理 |
| **3** | 上二下一 | 三个并行任务，底下留一格看汇总 |
| **4** | 2×2 | 四个项目同时推进 |

- 分隔线可拖动，比例写进本机 `localStorage`。
- 每格标题栏居中一个缩放滑块，55%–100%，按会话记忆。
- 每格挂载的是 DSH 原生 `conversation.content` 工厂实例：消息流、工具调用行、审批、
  Chat/Trajectory 切换、composer 全是原生的，**可以直接打字**。

<a id="preview"></a>

### 点文件链接：就地预览

> 0.19.2 起可用。它相当于把原生客户端右侧文件侧边栏的「点开就看」搬进了会话窗格；
> 预览层是**只读**的——不是文件管理器，也不能在里头编辑文件。

Agent 在对话里给你的文件不用另开窗口——直接在会话里点开：

![会话中点击文件链接后弹出的就地预览层：标题栏是文件名，正文渲染 Markdown 表格，底栏有「打开所在文件夹 / 在原生界面打开 / 关闭」](./docs/06-file-preview.png)

窗格里点一个文件链接（`dsh-resource://file/…`），会在面板上方弹出居中预览层：
Esc、右上角 ×、点遮罩都能关。内容按类型走最适合的渲染器——

| 类型 | 渲染 |
|:--|:--|
| Markdown | 标题 / 列表 / 引用 / 围栏代码 / 链接，含 **GFM 表格**、任务列表、frontmatter 字段卡片、删除线与文档内相对图片；围栏代码按语言着色 |
| 代码、纯文本 | 等宽 + 行号 + 语法着色（复用宿主 shiki 配色，深浅主题同步），长文件可「加载更多」 |
| 图片 | 原图等比适配 |
| PDF | Chromium 内置阅读器（翻页、缩放、下载都在） |
| HTML | 无脚本沙箱，样式生效、脚本不执行 |
| Word / Excel / PPT 等二进制 | 一句人话 + 「在原生界面打开」 |

数据走宿主的 `remote:workspaceFiles`（旧宿主 `remote.workspaceFiles`），和原生预览是**同一条端点**、同样按会话鉴权，
插件不自己拼路径、不直接读盘。底栏「打开所在文件夹」调宿主的
`remote:desktopFiles.open({ path, action: 'reveal' })`（0.2.3-alpha.3 起；更老的宿主回退 `remote.session.openWorkspacePath`），
在文件管理器里定位文件；需要原生整套能力（Office、超大文件）时，「在原生界面打开」会切回原生会话并把文件开进原生右栏标签页。

### 会话里的其它链接

> 0.19.3 起可用。

- **网址（http/https）**：点击就地开预览层，不会把插件面板切走。底部两个按钮由你决定下一步：「在原生界面打开」切回该会话并把链接开进原生右侧栏浏览器标签，「在外部浏览器打开」则开系统浏览器。按住 Ctrl / Cmd / Shift / Alt 点击保留浏览器原生行为。
- **裸资源链接（`dsh-resource://…`）**：会话文件同样进上面的预览层；评审、计划、子会话等其它资源给一句提示和「在原生界面打开」按钮，不自动切面板。
- **带行号的文件链接**（`:12` / `#L12`）：进预览层后自动滚到那一行；代码与纯文本文件支持行定位，分页读到目标行后再滚。Markdown 仍按排版渲染，行锚点只负责定位文件。
- 为什么不让网址直接进原生右栏：宿主 `RightbarRoot` 只在 `activePanelId === null` 时可见，插件面板激活时右栏被框架主动隐藏。想留在插件里、又想立刻用原生右栏，在结构上做不到，所以选择不擅自换面板。

> 原生右栏的预览组件没有对外导出，框架也只授权它的 owner 渲染
> （`slot 'rightbar.session' is not declared by this entry's children`），
> 所以这里是"用同一套数据、借浏览器原生渲染器"，不是把原生面板整块搬过来。

![工作区空态：进入时不自动占用窗格，由你从左侧挑选；0.21.0 起空态还带「新建会话」按钮](./docs/02-workspace-empty.png)

> **0.21.0 新增：空态新建会话（面板内嵌原生新建页）。** 空窗格引导位上有显眼的
> 「新建会话」按钮（强调色描边大按钮）。点击在**面板内**打开原生新建页——就是原生主视图上
> 那个带鲸鱼 logo、可以选择**工作区**和**对话模式**（含 0.3.0 聊天模式）的页面，与原生「新会话」
> 同一组件同一状态，只是嵌在窗格里、不离开插件；发出第一条消息后自动变成正常对话视图。
> 连点多个分栏的按钮，新建页出现在你点击的那个分栏（复用同一空白会话时自动挪移）。
> 走宿主 `uiWorkspace.connectWorkspace`（已核对 0.3.0 源码：只创建/复用，无导航动作），
> 0.2.2-rc.1 起就支持，并做运行时探测：老宿主上按钮自动隐藏，退回纯引导。

![三栏原生会话并排：消息流、工具调用与 composer 都是 DSH 原生的](./docs/02-workspace.png)

<a id="graph"></a>

## 智能体脉络：Agent Graph

一张神经链路图，把一个工作空间下的会话、以及每个会话派生的子代理之间的关系画出来。四列从左到右：

```
工作台  →  项目  →  主会话  →  子代理
```

- **边来自会话头真实的 `parentSession`**，不推断"同项目"这类弱关系——看到的就是实际发生的父子调度。
- **节点颜色 = 距离压缩点的远近**：正常 / 注意 / 临界；**节点尺寸 = 累计用量**，谁最重一眼能看出来。
- **点任一节点**，下方三个模块按它的子树重算：上下文构成、累计用量与预估费用、会话概览——
  不用来回切换会话，就能判断该不该继续、要不要交接。

![智能体脉络：节点颜色 = 距压缩点的远近，尺寸 = 累计用量（图中为模拟预警状态）](./docs/03-graph.png)

### 三个模块

| 模块 | 它回答的问题 | 数据口径 |
|:--|:--|:--|
| **上下文构成** | 此刻模型看到了什么 | 当前 prompt 的九类占比，是快照 |
| **累计用量与费用** | 这个会话一共烧了多少 | 四个 token 桶相加，是历史合计 |
| **会话概览** | 每个会话现在什么状态 | 模型 / 占用 / 风险 / 轮次，点进会话 |

「当前占用」和「合计」不是同一个量：前者是此刻占着多少，后者是历史上一共读过多少。

![选中节点后的联动：下方三个模块按该节点子树重新计算](./docs/04-graph-selected.png)

## 上下文监控

压缩点按 DSH 官方公式算，不是自己拍的百分比：

```
messageBudget  = contextWindow − reservedCompletionTokens   # 一次请求预留的输出
pressureBudget = messageBudget − policy.headroomTokens      # headroom 默认 4096
```

1,048,576 窗口、256,000 输出预留的模型，压缩点 **788,480 tokens（75.2%）**。早先版本用的是
`min(window × 80%, window − output − 64K)`，那是估算，会比 DSH 真实触发点提前预警——已改掉。

| 阈值 | 计算 | 含义 |
|:--|:--|:--|
| 🟡 **注意** | 压缩点 × 80% | 仍可容纳一次较长回复 |
| 🔴 **临界** | 压缩点 × 92% | 下一次大请求可能触发压缩 |

占用率取**服务端返回的 prompt 大小**（未命中 + 缓存读 + 缓存写），叠加最后一次采样后的增量，
不使用字符数估算。

### 占用率之外：压缩次数才是「要不要交接」的依据

占用率只回答「离压缩点还有多远」；是否值得交接，看的是这个会话**已经压缩过几次**。
DSH 每次成功压缩都会写一条 `compaction/summary` 事件（按 `compactionId` 去重），插件据此数真实压缩次数；
`compaction/prune`（工具结果裁剪）单列显示，一次裁剪可产生多条事件，**不并入压缩次数，也不参与下面的风险判定**：

| 压缩次数 | 到达临界线时 |
|:--|:--|
| **0 次** | 标「首次接近」——历史完整，会话仍可用，不推交接 |
| **1–2 次** | 标「临界」——建议交接：细节损失已经开始叠加 |
| **≥3 次** | 一过注意线就升级「临界」——社区共识：两次压缩即任务范围失控 |

刚压缩完 10 分钟内摘要最新鲜，提示自动降半级；日志尚未解析到的会话如实显示
「压缩次数未知」，不猜。

<a id="handoff"></a>

## 交接协议 v1

压缩会把早期对话换成摘要，路径、命令、报错通常最先丢——而这正是接手的人要用的。
按钮生成一段提示词，发进会话后由 Agent 产出结构化交接物：

```text
① 复制提示词  →  ② 发进目标会话
                        ↓
③ Agent 写 HANDOFF-<timestamp>.md
   （目标 / 进度 / 关键文件 / 已否决方案 / 未决问题）
                        ↓
④ 新会话粘贴接管消息
```

插件负责复制与定位：目标窗格会闪烁一次，避免粘错会话。

![通用交接提示词：左侧是为什么建议交接（压缩点阈值表），右侧是可编辑的协议全文，右下角「复制」](./docs/05-handoff.png)

## 费用口径

人民币。DeepSeek 自家模型读官方价目表（元 / 百万 token，谷时）：

| 模型 | 缓存命中 | 缓存未命中 | 输出 |
|:--|--:|--:|--:|
| V4.1 Flash `deepseek-flash`（旧名 `deepseek-v4-flash`） | 0.02 | 1 | 4 |
| V4 Pro `deepseek-v4-pro` | 0.15 | 4.5 | 13.5 |

峰时（北京时间周一至周五 09:00–12:00、14:00–18:00）**×2**。法定节假日与周末全天按谷时计（周末一律谷时，调休上班不改变判定）。节假日日历独立放在 `lib/holiday-calendar.js`，依据国务院办公厅正式通知覆盖 **2026–2027 年**（2027 按国办发明电〔2026〕10号，2026-11-05 公布），新增年份只需补一条日历数据，不改计费核心；顶栏提醒与日志分桶估算共用同一份日历。
对尚未公布通知的年份，顶栏徽标与预估费用会显式标注「数据不完整」，不再静默按普通工作日给出看似准确的估算。
`contextTimeline.cost` 已按峰谷分桶，直接分桶计算，不做时间推断。
非 `deepseek` provider 回退 models.dev 美元价，按 `1 CNY = 0.15 USD` 折算。

<a id="vs-context"></a>

## 致谢与 dsh-context 的关系

`dsh-context` 是这个生态里上下文分析做得最深的插件，也是本项目参考最多的一个：上下文占比怎么拆、
费用怎么按峰谷折算、面板信息怎么组织，都从它那里学了不少。它的 Fleet 页把当前 Agent 家族画成
Agent Network，我们用同样的父子关系模型，但放在跨项目的全局视图里。

**它现在是可选的，不是依赖。** 早期版本读的是它注册的 `contextTimeline` / `contextActivity` 投影，
没装它费用就是空的；现在费用改走 DSH 核心，上下文构成与压缩点改为**从会话日志自算**（0.18.1 起），
没装它的机器上七项构成也能正常显示：

| 数据 | 现在从哪来 | 没装 dsh-context 时 |
|:--|:--|:--|
| 模型名 | 核心 `modelSelection` 投影 | 正常 |
| 用量（四个 token 桶） | 核心 `tokenUsage` 投影（`{ver,seq,val}` 包装已解） | 正常 |
| 上下文占用 | 投影优先；没有则**从会话事件折叠估算**（system / 工具 schema / 各类消息按 4 字符≈1 token 估算） | 正常（估算值） |
| 上下文构成（七项） | 优先级：`contextTimeline.current` 的逐类明细 → **会话日志折叠的七项比例**（消息总量用 `contextBreakdown` 校准）→ 只有 `contextBreakdown` 三总量时整体记入「用户输入」并标注「消息量未细分」。分类与估算对齐 dsh-context 0.90.1（`source.kind` / `source.form`、`trim` + 块间 2 字符、工具表整体 `JSON.stringify` + 4） | 正常（与 dsh-context 占比对比平均差异 <1 个百分点） |
| 压缩点 / 输出预留 | 从日志 `request/context`（contextWindow）与 `request/header`（maxTokens）取 | 正常 |
| 费用 | 优先用投影的峰谷分桶；没有则**从会话日志重建**峰/谷（每条 `assistant/message` 带 `time` 和 `usage`） | 与装了它基本一致 |

装它的收益是**费用更准**（能区分峰谷，等于把白天的 2× 算进去），以及 Context 页那种逐请求的深挖。
两者可同时安装，互不冲突，人民币换算与峰时倍率一致。

没装它也能算：每条 `assistant/message` 都带 `time` 和 `usage`，插件按北京时间工作日
09:00–12:00、14:00–18:00 自己分桶。首次解析要几分钟，之后按文件 mtime 缓存。

`peakFactor`（默认 `1`）只在日志也读不出时兜底：`1.5` 表示假设一半用量在峰时，`2` 表示全峰时。

## 贡献者

<!-- ALL-CONTRIBUTORS-LIST:START -->
| <img src="https://github.com/Wanqiu12345.png?size=64" width="64" alt="Wanqiu12345"><br><sub><b>Wanqiu12345</b></sub><br><sub>代码 · 设计 · 文档</sub> | <img src="https://github.com/bowenliang123.png?size=64" width="64" alt="bowenliang123"><br><sub><b>bowenliang123</b></sub><br><sub><a href="https://github.com/bowenliang123/dsh-context">dsh-context</a></sub><br><sub>思路 · 数据口径 · 调研</sub> |
|:--:|:--:|
<!-- ALL-CONTRIBUTORS-LIST:END -->

名单遵循 [all-contributors](https://allcontributors.org/) 规范，见 `.all-contributorsrc`。

`bowenliang123` 不是代码贡献者：`contextTimeline` 的字段形状、峰谷折算口径和面板信息组织都参照他的项目定。

GitHub 右侧的 Contributors 只统计提交作者，所以不会出现他——这份名单是补那一块的。

---

<a id="install"></a>

## 安装

**插件管理器**：`插件 → 发现`，搜索 `dsh-session-matrix`。

**CLI**：

```bash
dsh plugin --profile web add dsh-session-matrix

# 升级
dsh plugin --profile web update dsh-session-matrix@latest
```

无需构建步骤，无需重启 DSH。浏览器若未刷新，硬刷新一次（`Ctrl / Cmd + Shift + R`）。

**源码安装**：把仓库路径写进 profile 的 `dependencies`（`link:`）与 `dsh.profile.bundles`，
执行 `pnpm install` 后重启。

> 插件免费、无遥测、无运行时依赖。用着顺手的话，[点个 Star](https://github.com/Wanqiu12345/dsh-session-matrix)
> 会让更多 DSH 用户在搜索里看到它。

## Requirements

| 项 | 值 |
|:--|:--|
| DeepSeek Harness | `>= 0.2.2-rc.1`（宿主门禁实际只解析 `engines.dsh`；`dsh.compatibility.dshReleases` 为目录元数据：0.2.2-rc.1+ / 0.3.0-alpha.1+ / 0.4.0-alpha.1+） |
| Node.js | `^22.19.0` 或 `>= 24` |
| 实测 | DSH `0.2.2-rc.x`（Windows 11 / macOS）、`0.3.0-rc.1 / rc.5`、`0.4.0-alpha.1`（真实宿主：多窗格嵌入、新建会话、工作区切换、脉络、文件读取；桌面端 0.3.0-rc.5 由用户实测真实发消息与「打开所在文件夹」） |
| 运行时依赖 | 无（四个 JS 模块 + 一个提示词模板，无构建） |
| 宿主服务 | `webServer`、`sessionQuery`、`sessions`、`connection`（缺 `connection` 时接口不注册） |

> **0.3.0 适配说明**：宿主把投影运行时状态拆进 SessionData 后，`sessionQuery.inspectSession` 与
> `sessionProjectionCache.cachedSnapshot` 被移除、`sessionProjections.snapshot` 弃用。插件统一改走
> `observeSession`（0.2.2-rc.1 起就存在，活/冷会话同一入口，宿主自带按 revision 的 prepared 缓存），
> 投影注册表在 0.3.0+ 用新读面 `getProjections`，旧宿主仍走 `snapshot`。一份代码同时跑
> 0.2.2–0.3.x；`capabilities.sessionReadFace` 字段可远程核对实际生效的读面。

> **0.4.x 适配说明（基于 0.4.0-alpha.1 官方源码 + 真实宿主实测）**：
> - Cordis 关联服务键由 `.` 改 `:`：读取面与 `remote:desktopFiles` 均新键优先、旧键兜底；
> - 「打开所在文件夹」原生操作自 0.2.3-alpha.3 从 `remote.session.openWorkspacePath` 迁至
>   `remote:desktopFiles.open({ path, action: 'reveal' })`，插件新面优先、旧宿主回退旧方法；
> - `ctx.on()` 第三参数布尔简写改 `EventOptions`：本插件三处订阅均为两参数，不受影响；
> - `observeSession`、`getProjections`、`sessions.retain`（含 `facets: { conversation: true }`）、
>   `SessionProvider`、`conversation.content` 工厂（`onWorkspaceSelected`）、`uiWorkspace.connectWorkspace`
>   在 0.4.0-alpha.1 签名不变，已在真实宿主实测通过（见 [CHANGELOG](./CHANGELOG.md) 0.21.7）；
> - `engines.dsh` 的 `>=0.2.2-rc.1` 在宿主门禁中按 `includePrerelease` 方式放行 0.4.x。

## 安全

三个接口注册在 `ctx.connection.fetch` 上，因此走 Connection 的认证通道：

```js
connection.fetch.register({ path: '/api/session-matrix/overview', methods: ['GET','HEAD'], ... })
```

- 认证由宿主的 `connection.admit()` 完成：没有 cookie 401，非 owner principal 403。
- **没有**无鉴权回退：`connection` 缺失时接口直接不注册，面板会提示取数失败。
- 路由随插件生命周期注册/卸载，卸载后再访问返回 404。
- `connection` 是 0.2.2-rc.1 起就有的服务；本插件 `inject` 里已声明它。

## Known limitations

- 仅 DeepSeek 模型按人民币计价；其他 provider 走 models.dev 美元价。
- 子代理用量按会话独立统计，不并入父会话（脉络里选中主会话时，模块按子树汇总）。
- 法定节假日按国务院办公厅正式通知内置，覆盖 2026–2027 年（节假日与周末全天谷时，调休上班不改变判定）；覆盖范围外的年份（如 2028 及以后通知尚未公布）费用估算会显式提示数据不完整。
- 归档集合读自 `storages/workspace.json`；DSH 若调整该表结构，需同步修改读取逻辑。
- 预览层只渲染文本、代码、Markdown、图片、PDF、HTML；Office 文档请走「在原生界面打开」。
- 代码与围栏代码已按语言着色（与原生共用配色变量），但数学公式、Mermaid 与脚注仍按原文显示，需要渲染时请走原生预览。
- 预览依赖宿主的 `remote:workspaceFiles`（旧宿主 `remote.workspaceFiles`）；该服务被裁掉的精简 profile 里，预览会给出可读提示而不是白屏。
- 网址链接在插件内预览层打开，不会自动切走面板；要原生右侧栏或系统浏览器时点底部按钮。部分站点禁止 iframe 嵌入，预览会空白，这种情况请用底部按钮打开。评审 / 计划等原生标签页同样需要先点「在原生界面打开」。
- 预览里的 Markdown 链接只放行 http(s) / mailto / dsh-resource，`javascript:` 等危险协议会被降级为不可点。
- 代码里没有平台分支，安装与运行不依赖特定平台。

## 架构

```
lib/index.js            宿主半边    Cordis 插件，三个 JSON 路由，读投影，价格表
lib/client.js           浏览器半边  React 面板，两个视图，交接弹窗
lib/usage-split.js      用量拆分    token 归类与费用分桶
lib/holiday-calendar.js 节假日日历  2026–2027 国务院安排 + 峰谷规则（单源）
lib/handoff/v1.md       交接协议    以数据形式发布
scripts/sync-calendar.mjs 日历镜像   把日历数据生成进 client.js（测试防漂移）
test/*.test.mjs         契约与单元测试 150 项 + 43 个会话分桶比对，不联网，伪造 DSH 上下文
```

宿主不渲染，客户端不读文件；数据只走三条路由。渲染异常由面板内的错误边界接住，
单个组件出错不会让整个 DSH 窗口空白。

## 开发

```bash
npm test            # 10 个测试文件 / 150 项检查（另 43 个会话比对），不联网
npm pack --dry-run  # 查看将发布的文件清单与体积
node scripts/sync-calendar.mjs  # 修改 lib/holiday-calendar.js 后镜像到 client.js
```

无构建步骤；修改 `lib/client.js` 后 DSH 会热重载面板。

## License

[MIT](./LICENSE)

---

<details>
<summary><b>English</b></summary>

**A multi-Agent session console for DeepSeek Harness.** It adds one sidebar entry. Inside: two native
conversation panes by default (up to four), an Agent graph drawn from real `parentSession` data,
read-only in-panel preview for file links (since 0.19.2) and for http(s) links in a conversation
(since 0.19.3), and a handoff protocol that moves work to a fresh session before compaction drops the
details.

```bash
dsh plugin --profile web add dsh-session-matrix
```

**Workspace** — session list grouped by project (subagents folded, archived hidden) plus 1–4 panes.
Layouts: 1 full, 2 columns, 3 as two-over-one, 4 as 2×2. Dividers drag; each pane zooms 55–100%.
Every pane runs DSH's own `conversation.content` factory, so messages, tool rows, approvals, and the
composer are native.

**Agent Graph** — a directed four-column topology. Edges come from `parentSession` in the session
header; node colour is distance to the compaction point; node size tracks cumulative usage. Selecting a
node re-scopes three modules: prompt composition, cumulative usage and cost, and a per-session matrix.

**Context** — the compaction point follows DSH's own formula: `window − reserved output − 4096`,
which is 788,480 tokens (75.2%) for a 1,048,576 window with 256,000 reserved. The watch line sits at 80% of that point, the critical
line at 92%. Occupancy uses the provider-reported prompt size, not a
character estimate.

**Handoff** — protocol v1 writes `HANDOFF-<timestamp>.md` (goal, progress, key files, rejected
approaches, open questions) plus a takeover message for the next session; the target pane flashes so
you paste into the right one.

**Cost** — CNY, DeepSeek's official price list, peak hours at 2×; other providers fall back to
models.dev in USD at `1 CNY = 0.15 USD`. Since 0.19.3 the header carries a peak/off-peak badge showing
the price in effect, Beijing time, and a countdown to the next switch.

**Requirements** — DSH `>= 0.2.2-rc.1` (`engines.dsh`, admitted with prereleases; `dshReleases` metadata lists
0.2.2-rc.1+, 0.3.0-alpha.1+, 0.4.0-alpha.1+), Node `^22.19` or `>= 24`, no runtime dependencies. Verified on
Windows 11 and macOS with DSH `0.2.2-rc.x`, and on DSH `0.3.0-rc.1` / `0.4.0-alpha.1` real hosts for embedded panes,
in-pane new session, workspace pick, graph and file reads; real message sending is left to a credentialed environment.

**Relationship to dsh-context** — the main reference for this plugin's data model. It is optional:
cost, composition and compaction counts are recomputed from session logs, so the panel works the same
whether it is installed or not. Both use the same CNY conversion and peak-hour multiplier. Install both
if you want per-request tracing in Context; use this one to run several sessions and decide which to hand off.

</details>
