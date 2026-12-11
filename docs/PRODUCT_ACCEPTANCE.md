# LifeOS 产品化整改专项（2026-12-11）

用户明确授权：按原始产品需求整改全部三业务与统一 UI；停止新增业务、重复原型及无业务收益底层扩展。保留 PRODUCT 七项排除和已有数据、安全边界。此文件成为当前产品交付验收基线，历史 ROADMAP 里的工程完成项不能替代用户验收。

固定审查基线 main 1d0e79faf55211cf26513bcc279a5a73a690d2f0（tree d95d6631bb121bce55ae34911e0630832c7519a8）。核查 PRODUCT、ROADMAP、AGENTS、HANDOFF、IMPLEMENTATION、UI_GUIDELINES、OSS_REUSE_AUDIT、根依赖、递归文件清单、三个 manifest、app 路由、workbench、plugin-workspace、plugin-apps、kernel-tasks、kernel-schedule-settings 源码。此为主要需求及入口审计；尚未逐文件复审、启动用户本机或实测新 UI。开放 PR #84（独立队列证据）、#60（旧 SQL 预研）保留暂停，禁止重复合入。

## 状态和完成门禁

C=现有代码可见/已有记录，待业务验收；P=部分实现、独立 CLI/原型或静态展示；M=正式入口缺失或未确认。V=当前正式版本经真实用户场景、截图和操作记录验收才可标记。下列初始项均未标 V；历史 CI 只作为证据。每项保存 commit、URL/入口、环境、数据类型、实际操作、截图/日志（脱敏且私有）、期望与实际、失败及复验。真实用户本机网络、家谱及 08:00 日报需要本机操作者确认；禁止模拟成功。测试数据注明 fixture，失败、过期、未知独立展示。

| ID | 优先级/窗口 | 用户需求 | 当前证据与状态 | 必须通过的用户操作 |
|---|---|---|---|---|
| UI-01 | P0 Core | 统一 1Panel 风格 Shell、侧栏、导航、页面标题 | P：workbench/plugin-workspace/plugin-center 独立布局、自定义 CSS | 首页、管理及三个业务页导航一致，刷新/返回保留合理状态，当前页明确 |
| UI-02 | P0 Core | 成熟表格、Tab、表单、弹窗、骨架屏、空/错/忙态 | P：自定义组件；根依赖未接入 shadcn | 1280/1440 桌面、390/320 移动端，键盘操作、确认/取消、长文本、失败、无整页横溢出；逐页截图 |
| UI-03 | P0 Core | 首页展示日常业务而非规划/工程信息 | P：workbench 静态应用入口、安装引导 | 一眼看到今日情报、网络最近结果、图谱入口；未知状态明确，不填虚构数字 |
| PL-01 | P0 Core/D | 父子模块、依赖、独立安装/启停、卸载、资源归属 | C：Supervisor、/plugins、已有 Chromium | 真安装/启停/依赖阻断/保留重装/确认删除，禁止误删共享数据 |
| PL-02 | P1 Core/D | 升级、回滚与安全操作反馈 | P：包、收据及恢复基础 | 使用旧版本数据升级、兼容性提示、故障回退；不暴露任意执行 |
| A-01 | P0 A | ChatGPT 产品功能、官方来源、会员权益/价格/额度 | P：chatgpt-notes/membership/source-memory，静态报告 | 查看最新事实、来源日期链接、差异及未知项；失败保留旧证据 |
| A-02 | P0 A | Codex 功能/版本、OpenAI 模型发布及能力 | P：releases/model-notes/history | 查看各主题独立分类与变化时间线；区分官方事实/候选，不新增七项排除 |
| A-03 | P0 A/Core | 业务页直接刷新、进度、任务结果 | P：kernel-tasks 已存在，正式应用仅静态 iframe | 情报页直接发起已授权固定任务，真实状态/取消/结果；完成后重新读取报告 |
| A-04 | P0 A | 日报、历史归档、差异与本地收件箱 | P：daily-digest/history/local-inbox 已有处理器 | 按日期浏览日报，查看来源、历史、已入箱与空状态；重复执行不重复投递 |
| A-05 | P0 A/D | 每天 08:00 自动日报 | C：#90/#93 PG17 Worker 与授权 UI 已合并 | 用户专用 PG/peer、显式授权、真实 Worker、08:00 当日执行、实际入箱；保留收据 |
| A-06 | P1 A/D | 重要更新通知 | M：外部通知关闭 | 用户独立授权、渠道选择、实际接收、去重/失败记录 |
| B-01 | P0 B | 本机网卡、网关、DNS、IPv4/IPv6 | P：diagnostics/curl/public-ip CLI、静态报告 | 页面授权执行、分阶段显示真实结果及时间、原始证据；异常/未确认区分 |
| B-02 | P0 B | 代理/机场质量 | P：curl-evidence/quality-series，正式动态入口缺 | 明示直连/指定代理，执行可授权探测，延迟/丢包/失败证据，不泄露凭据 |
| B-03 | P0 B | NextTrace/MTR、运营商/骨干、Globalping、目标/回程 | P：route-trace/asn/globalping/reverse-evidence | 真实执行、跳点表、探针地区/目标、可观测性标签；双主机证据才确认回程 |
| B-04 | P1 B/D | 历史趋势、定时检测、异常通知 | P：history/monitor/monitor-journal，正式入口缺 | 多次真实运行持久化趋势，独立定时授权、阈值异常及通知去重；允许停用 |
| C-01 | P0 C | 动态成员/关系图谱编辑、缩放/查找 | P：prototype/client.js 与 workbench 私有编辑，正式入口仅静态 | 从应用页新建、添加/编辑成员与关系、查找、保存、重开；禁用入口后阻断访问 |
| C-02 | P0 C | 泸州、重庆永川、任意两个地区称谓对照 | C：dialect/siblings、#74/#81 | 双向选择成员、对照两地区、解释路径与歧义，历史/待核实称谓明确 |
| C-03 | P0 C | 私有数据持久化、备份与恢复 | P：private-files/backup/encrypted-backup、resource-port | 新建私有数据、保存重开、加密备份、恢复、默认保留卸载数据；实际私有内容不上 Git |
| DEP-01 | P1 Core/D | 本机稳定、自托管、移动端 | P：回环启动/Worker 指南 | 冻结安装、构建、重启、恢复、移动端与本机/1Panel 部署；公网前单独安全验收 |

## 交付顺序及协调

用户指定 Monica 新版深色界面为个人工作台视觉基准，1Panel 保留专业工具参考；详细见 [UI_GUIDELINES](UI_GUIDELINES.md)。已创建并行任务 Core #97、A #98、B #99、C #100、D #101。

- Core 独占公共 Shell、导航、UI token/组件、根依赖锁及集成文档；先提供真实可操作的统一业务工作区。A 独占 AI UI/业务，B 独占网络 UI/探测，C 独占家谱 UI/编辑，D 只承接实际阻塞的固定授权、调度和数据保护。使用独立分支、禁止覆盖其他窗口成果。
- 首轮 Core 切片：复用既有 KernelTasks/KernelScheduleSettings，在已启用 AI 正式业务页加入报告/任务与调度切换，原静态报告和沙箱保留。后续拆分业务页中任务/调度与档案/收件箱视图；不新建第二套任务中心。此提交只完成代码候选，A-03 仍需浏览器验收。
- 后续并行：Core 统一 Shell 及可访问组件；A 完善主题/日报/历史/收件箱；B 将已有探测及任务证据接到最小固定授权正式 UI；C 接入已有可信单用户编辑与私有存储。B/C 仅在真实执行所需边界由 D 提供最小固定接口；禁止取消沙箱、任意命令/URL、任意写入、公开个人数据。D 完成已部署 Worker 用户侧验收；通知在业务 P0 稳定后。
- 复用方案：按 OSS_REUSE_AUDIT 增量采用 shadcn/ui（Tab、Dialog、表单），复杂表格才评估 TanStack Table，趋势才评估 ECharts，家谱先保留现有编辑/关系算法，确有交互收益才验证 React Flow。使用 NextTrace/MTR/curl/Globalping、现有 pg-boss；不要复制 1Panel/Family Tree CN 源码。每项新依赖先确认固定版本、许可、安全/维护、构建、回退。首轮无新依赖。
- 完成门禁：独立 PR 经 frozen install、类型、生产构建、受影响测试及真实浏览器验收；集成后逐项记录，用户现场差异保留。没有浏览器/真实环境则明确受阻，保留未验收状态。全表 P0 达标后补 P1；P1 按产品要求完成后停止专项开发。P2 全部暂停。

## 最新验收证据（2026-12-11，main 4c46594）

固定 PR #113 01fb33e → bcbfb4f，Foundation 48736236364、AI native history 48736236155、Business workspace 48736236193 均成功。Core 444/444，application/OCI 通过；独立 AI live probe job149817248418 HTTP403，保留失败。job149817246546 实际 Chromium 持久 fixture 历史/收件箱 1280/390/320、非法查询/跨站/恢复/停用通过；job149817246531 实际正式网络入口预览、取消预览、确认 runner 基础探测、私有收据刷新恢复、390/320 与停用通过。36 张 fixture PNG artifact 16496537610 已下载，320px AI/网络/家谱报告标题完整，AI Tab 换行，管理健康信息可读；真实网络结果不截图、不输出。#107/#112 已合并、旧截图整改证据见 workstreams/core-product-ui.md。
D #114 f9a4e19 → 4c46594，Foundation 48736249985、Business 48736250103、Family 48736249913 均成功；448/448 core、60/60 family（D 交接 #100 评论7613374801）。正式家谱固定 /api/family-archive 已交付，C 仅需复用现有 UI 接入，Core 注册；联合页面验收尚缺。无用户真实家谱访问。

| 验收项 | 现阶段（C/P/M，非 V） | 剩余操作 |
|---|---|---|
| UI-01/02 | C：统一 Shell、四视口与实际截图，移动标题/Tab 修复通过 | 家谱动态页、用户本机复验 |
| UI-03 | P：真实启用状态、日报收据、业务入口 | 网络最近结果摘要仍需真实来源，用户首页操作 |
| PL-01 | C：真实包启停、管理回归、#114 保留/重装/清除宿主测试 | 家谱页面联合生命周期、用户私有数据验收 |
| A-01–04 | C：原生历史/收件箱与调度入口、fixture 真实浏览器 | 实际来源 HTTP403，真实日报及用户授权操作 |
| A-05 | C：既有 Worker/PG17 专项 | 用户专用 PG17、授权、真实 08:00 入箱 |
| B-01 | C：正式页面 runner 基础探测 | 用户本机 IPv4/IPv6/DNS/出口证据 |
| B-02/03 | P：固定请求、HTTP/MTR runner 专项 | 用户指定代理、路由/地区探针及双主机证据 |
| C-01–03 | P：#103 独立可信编辑器、#114 固定宿主与安全测试 | 正式 UI、初始化/添加/预检确认/重开/冲突/加密备份恢复/保留重装/确认清除 |
| P1 项 | 保留原状态 | P0 后按真实需求处理；P2 停止 |

以上为隔离 CI/fixture 及 CI runner 真实探测证据，未完成用户本机 V。正式页面仅在已启用状态挂载，保留静态 sandbox 和数据边界。

## 家谱正式入口候选（2026-12-11）
#116 ecc7e5e 三 PR workflow 48738662906/48738662893/48738662887 成功，449/449 core、61/61 family；已合并 c24fe4b。Core 复用 FamilyProductWorkspace 默认导出，启用的 /apps/family.graph 默认辈分谱，静态报告独立 Tab 保留沙箱。接通 C 实际 HTTP/Chromium 脚本，补四视口 fixture 截图与真实管理 UI 二次确认 purge；此候选 CI/浏览器未执行确认，仍不标 V。用户本机保持待验收。
