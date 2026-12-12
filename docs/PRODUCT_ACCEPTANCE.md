# LifeOS 产品化整改专项（2026-12-11）

**2026-12-13 最新用户决策：仅承诺桌面端 UI，1440px 主尺寸深浅主题、1280px 基础回归；暂停手机和平板专项适配及默认视觉门禁。历史移动端证据仍保留；业务、授权、数据、隐私、安全及部署门禁不变。**

## WebDeck #142–#145 标准插件交付与本机验收（P0）

WebDeck 入口：启用且无有效 HTTPS、当前地址不符或原生服务不可用时不得挂载工作区。修复后点「重新检查入口」，仅同源原生服务探测通过才可进入。已通过隔离 Chromium 模拟验证，非真实账号验收。

2026-12-12 产品代码基线 `8884ca20`：#142 合并提交 `fb731cd` 已将 Better Auth、PostgreSQL 适配器、初始化/迁移/只读预检及 HTTPS/PG smoke 归属 `plugins/webdeck/runtime/`，旧 `services/webdeck/` 已删除；生产服务由 LifeOS 原生宿主管理。#143 稳定了正式部署指南锚点和验收证据；#144 同步了交接、路线图、产品验收和 WebDeck 专项状态；#145 清理了插件中心旧手动打包/旧环境变量说明，统一显示内置目录安装与更新。#145 的 Foundation workflow `48917224916` 与 Business Apps/Chromium workflow `48917225015` 总体成功；其中独立 AI 外部来源探测曾返回 HTTP 403，未影响确定性测试。合并后主线 Foundation CI `48917655222` 四项全部成功。自动化浏览器使用隔离 fixture 账号和数据库；个人 Mac、真实账号、既有收藏及本机证书/PG17 尚未验收。 #138 (`443f18a0`)、#140 (`5c695f2`) 与 #139 (`8884ca20`) 已依次合并，交付中心、GitHub 实时交付证据和统一生命周期总览均进入主线；各 PR 的 Foundation、Business Apps/Chromium 及适用的 Family integration 验收通过。合并后主线 Foundation CI `48927343620` 全部通过。

- 当前唯一部署入口：[SETUP](SETUP.md#webdeck-正式本机部署)；旧 `services/webdeck`、旧双域、`LIFEOS_WEBDECK_ORIGIN` 和独立服务命令均为历史方案。
- [x] 标准插件原生宿主、统一 HTTPS、插件生命周期、插件内运行/运维依赖归属；删除旧独立服务目录。
- [x] 插件中心内置目录一键安装/更新与宿主服务管理；移除 WebDeck 通用手动打包指引及过期环境变量说明。
- [x] #142–#145 合并；最新主线 Foundation CI 4/4 通过，PR #145 的 Chromium 安装引导断言通过。
- [ ] P0 用户 Mac：先核对分支/工作区/进程，再备份插件存储、WebDeck PG17 auth/业务 schema、私有配置/证书/密钥，并验证备份可恢复。
- [ ] P0 用户 Mac：只读部署预检、统一 HTTPS 启动、原账号重新登录、既有收藏读取/同步、停用/启动及其他三个插件回归；默认保留全部数据。
- [x] #138、#140、#139 已按顺序合并：#138 `443f18a0` 交付协调中心；#140 `5c695f2` 实时交付证据与浏览器验收；#139 `8884ca20` 统一生命周期总览。无重复业务实现，保留独立验收边界。
- #84（pg-boss 隔离实验）与 #60（家谱 SQL 预研）保持暂停，不阻塞 WebDeck 本机部署。
- P1/P2 暂停；本阶段停止新增 WebDeck 业务功能与重复架构扩展。

## 2026-12-12 · 插件卸载范围提示

仅模拟卸载计划：网页收藏无专属文件时不得暗示已删除收藏；家谱仅在计划列明时提示档案；父子级仅列实际文件归属。检查默认保留、错误 ID 阻断、正确 ID 后可确认，随后取消，不执行卸载。

## WebDeck 原生交付与旧架构清理（P0）
2026-12-12 #137 5e44ca4 五项 CI 全绿；真实 PG17/HTTPS Job 150242010229 验证既有账号、原生 React、无 iframe、单一 HTTPS、无独立监听、启停重装。基于该验收删除独立服务、构建和 UI 回退，原生为唯一生产模式。LifeOS 启动时配置 LIFEOS_HTTPS_ORIGIN、LIFEOS_HTTPS_KEY、LIFEOS_HTTPS_CERT；保留 WEBDECK_DATABASE_URL、WEBDECK_AUTH_DATABASE_URL、WEBDECK_AUTH_SECRET 和离线初始化/迁移/预检，旧 WEBDECK_ORIGIN、WEBDECK_TLS_*、LIFEOS_WEBDECK_* 不再作为产品入口（旧 managed 配置明确提示迁移）。保留两套 PG 运行角色和所有数据；原用户重新登录，不自动迁移 cookie。统一宿主代理仍剥离非插件请求 cookie，固定插件 API 接管认证。独立 React/esbuild 锁与构建删除；Playwright 固定版本作为纯测试依赖，原有真实拖拽/导入导出/移动/尺寸等用例迁到原生生产 launcher，同一既有账号数据进行停用/重装/端口保护回归。保留隔离旧认证路径仅用于兼容回归，生产不暴露；保留唯一实际需要的 Better Auth/PG 驱动及离线操作工具。新 SHA 必须完成全量 CI 和真实截图，未通过前保持 Draft，禁止删库/提前合并。


## 2026-12-12 · 本地安装结果核对

在隔离预览的 /plugins 选择虚构文件并检查，拦截所有 API。模拟提交后断线：列表已有相同 ID 时保留文件、要求核对版本且只发一次模拟安装；列表不可读时先刷新。仅同名异 ID 不阻止重试。回执和列表核对通过才清空选择并提示成功。

## 最新用户决策：标准插件实际重构（2026-12-12，优先于历史方案）
2026-12-12 用户再次明确：本次要求实际重构既有 WebDeck 为 LifeOS 标准插件，清理与标准插件交付无关的代码、配置、依赖、构建及部署入口。取消独立产品/独立网页客户端作为交付目标、独立 MV3/newtab 与 Tauri；未来浏览器扩展由 LifeOS 整体承担。优先审查并复用现有插件契约、导航、宿主认证/授权、资源及生命周期；保留 WebDeck 业务 UI、收藏/分组/拖拽/搜索/壁纸、导入导出及已有数据。独立 HTTP/TLS 网关、登录、服务进程和专属打包须逐项核对依赖，能由宿主安全接管的部分完成迁移后删除；若宿主尚缺必要能力，仅补最小固定安全接口，禁止绕过授权或提前删除仍被引用的实现。保留 PG 数据、备份及迁移/回滚，默认禁止清除用户数据。先审查实际代码与在途 PR，独立重构分支，完成标准安装启停升级卸载、实际浏览器及其他插件回归后再合并。


用户明确授权：按原始产品需求整改全部三业务与统一 UI；停止新增业务、重复原型及无业务收益底层扩展。保留 PRODUCT 七项排除和已有数据、安全边界。此文件成为当前产品交付验收基线，历史 ROADMAP 里的工程完成项不能替代用户验收。

固定审查基线 main 1d0e79faf55211cf26513bcc279a5a73a690d2f0（tree d95d6631bb121bce55ae34911e0630832c7519a8）。核查 PRODUCT、ROADMAP、AGENTS、HANDOFF、IMPLEMENTATION、UI_GUIDELINES、OSS_REUSE_AUDIT、根依赖、递归文件清单、三个 manifest、app 路由、workbench、plugin-workspace、plugin-apps、kernel-tasks、kernel-schedule-settings 源码。此为主要需求及入口审计；尚未逐文件复审、启动用户本机或实测新 UI。开放 PR #84（独立队列证据）、#60（旧 SQL 预研）保留暂停，禁止重复合入。

## 状态和完成门禁

C=现有代码可见/已有记录，待业务验收；P=部分实现、独立 CLI/原型或静态展示；M=正式入口缺失或未确认。V=当前正式版本经真实用户场景、截图和操作记录验收才可标记。下列初始项均未标 V；历史 CI 只作为证据。每项保存 commit、URL/入口、环境、数据类型、实际操作、截图/日志（脱敏且私有）、期望与实际、失败及复验。真实用户本机网络、家谱及 08:00 日报需要本机操作者确认；禁止模拟成功。测试数据注明 fixture，失败、过期、未知独立展示。

| ID | 优先级/窗口 | 用户需求 | 当前证据与状态 | 必须通过的用户操作 |
|---|---|---|---|---|
| UI-01 | P0 Core | 统一 1Panel 风格 Shell、侧栏、导航、页面标题 | P：workbench/plugin-workspace/plugin-center 独立布局、自定义 CSS | 首页、管理及三个业务页导航一致，刷新/返回保留合理状态，当前页明确 |
| UI-02 | P0 Core | 成熟表格、Tab、表单、弹窗、骨架屏、空/错/忙态 | P：自定义组件；根依赖未接入 shadcn | 1440px 主桌面深浅主题、1280px 基础回归，键盘操作、确认/取消、长文本、失败、无整页横溢出；按变更范围截图 |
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
| DEP-01 | P1 Core/D | 本机稳定、自托管 | P：回环启动/Worker 指南 | 冻结安装、构建、重启、恢复、本机桌面与 1Panel 部署；公网前单独安全验收 |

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


## UI-03 首页生活仪表盘候选（2026-12-11 用户确认，替代原业务摘要）
用户确认首页独立生活仪表盘：时间与日历、天气、今日计划、重要倒计时、时间进度、便签、快捷收藏。隐藏插件业务摘要及重复管理入口，侧栏和正式业务页保留。个人记录保存在当前浏览器 localStorage（有界、验证、保存失败明确；暂不跨设备同步）；天气由用户主动选城市后通过固定 Open-Meteo 服务查询，不使用定位，默认未选择，失败明确。七项排除保持。无新增依赖，拖拽/布局编辑/同步暂缓。
验收：七组件独立于插件状态、持久化、日期边界、固定天气城市/失败/跨站拒绝、四视口深浅主题、业务侧栏回归。待实际 CI、天气联网和用户截图，非 V。

## WebDeck #122 立项验收（用户新增，2026-12-11）
用户批准 #122 WebDeck 独立网页收藏桌面，左侧顶部可启停入口、右侧页面分组、文件夹/图标/搜索/壁纸/导入导出。统一 React/Next.js/TypeScript/PostgreSQL17；首版权威 DB、认证、跨设备共享、独立网页及 LifeOS 嵌入；P1 标准插件内优化，独立浏览器扩展取消，独立 Tauri 取消。共享业务组件、同一权威 API，独立运行可脱离 LifeOS；七项排除继续，收藏服务器网址不等于恢复服务器管理。
W0 实际候选选型/许可；W1 真实 PG17、认证与权限负例、事务及恢复；W2 完整业务与四视口、原插件联合回归；W3 真实双客户端同步、独立部署/剥离、共享引用 keep/purge 与性能。指标与操作见 [专题](workstreams/webdeck.md)。全部 M（计划），尚无运行代码；#120 CI 与真实天气通过、合并 cd8dca5，用户本机 V 仍待确认。

## WebDeck W0 通过 / W1 待验
W0 6453ce8 已通过：Foundation 48766994729（455/455、类型/构建/application/OCI 成功；独立 AI probe HTTP403 保留），W0 48766994706/job149921131863 六组真实 Chromium pointer/keyboard、390px无横溢出、零外联；artifact16513677948（23文件、12截图）。gzip 76050/78160/78388 B，1000收藏/100当前渲染首屏中位42.4/55.8/42.1ms、JS heap 18.0/28.0/14.8MiB；Homarr 200/1000项 p95 2.253/6.927ms。仅实验切片，5次首屏、单次JS heap非RSS，Mac多标签、完整产品预算待验。选定 dnd-kit@6.3.1/sortable@10.0.0/utilities@3.2.2 + CSS Grid，Homarr c2a11834 三纯算法文件为 W2 局部复用范围（移植保留 Apache-2.0、上游来源和许可；未 vendor），Mue 仅参考。
W1 第一切片已提交：纯TS有界 workspace 模型，独立 webdeck DB/schema 固定迁移，规范化 board/folder/bookmark/receipt，owner RLS、固定 runtime role、参数化批量快照、CAS行锁、幂等收据、事务回滚及未知提交重试语义；复用既有 DatabaseSession 与 pg@8.16.3 候选，未加入生产依赖锁。新增真实PG17 CI 双连接、权限负例、回滚、重启及独立库备份恢复。尚未取得新CI，未创建用户数据库、开放API、实现认证、布局/资产/增量接口或生产生命周期。当前内部 owner 必须来自未来可信认证适配器；RLS依赖可信服务设置主体，禁止暴露任意SQL。首切片全量有界CAS替换，后续W2按需增量；当前 receipt 无自动清除，保留幂等历史，后续明确配额/保留策略。W1 必须继续验收实际PG、冻结驱动、身份与安全API，禁止提前开放网络。

## WebDeck W1 验收
73e1984 四项真实 CI 全成功：Foundation48768130654（459/459、application/OCI/live成功）、W0 48768130649、Business48768130667（三业务联合及天气HTTP200、artifact16512469949）、W1 48768130643/job149925020315。PG17 实际重启映射32768→32769，受限连接重建成功，持久化与独立库 pg_dump/pg_restore 均通过；driver lock artifact16512234809。
W1 第二切片候选：独立 services/webdeck Node HTTPS 服务（继续复用同一 TS/PG 业务，不调整 LifeOS 绑定或 Worker）；核查 Better Auth 稳定 v1.7.30（MIT）官方源码/package exports，固定 pg@8.16.3。独立 auth schema、auth/runtime 分角色、显式操作者迁移及创建账户、公开注册关闭、HTTPS secure cookie、服务端会话、固定 Host/Origin、大小上限、认证 GET/POST + ETag/If-Match、CAS/幂等及状态码。实际隔离 TLS+PG CI 验收候选含双会话、跨用户、错误密码、会话撤销、CSRF、权限及拒绝注册。依赖传递锁由实际 CI 产出后冻结；尚未通过新 CI、未部署，未开放公网。单进程 rate limit；未来部署需审核备份包含 auth/schema、私有证书/配置、密码恢复及 operator orphan 账户处理。W2 UI 等认证HTTP通过后接入，禁止临时无认证入口。

31bff9e 实际验收：Foundation 467/467、W0/PG/HTTPS均成功，HTTPS48783054664/job149976207007 真浏览器图片跨会话持久化、文件夹9图、HTML导入预览、实际JSON/HTML下载、重载注销、0外联；gzip86658B（84.6KiB），audit0，artifact16520918350。复核两锁字节与入库一致、实际三张桌面/移动截图。发现搜索按钮文字换行、文件夹面板小、测试数据过少；本轮仅UI必要修正：合并为单搜索框+收藏/网页切换，搜索按钮不换行，文件夹双列宽/3×3预览，底部许可，66收藏/6组/12根图标的高密度实际截图fixture，1280/1440及320/390；新CI尚待。壁纸为虚构渐变测试，用户壁纸不上传；实际参考中的自由尺寸、跨容器拖拽、内置小组件及正式嵌入仍待，图片总2MiB限制保留。

f93ef29 实际验收：3554e6b 五项 CI 已通过；最新 Foundation48783657942 467/467、W0 48783658184、PG48783657970、HTTPS48783658015/job149978283958、Business48783657947 全成功。认证和UI npm ci/audit0；artifact16522337282 实际下载8截图及2锁，UI fc1bb29dea3caa1ec927e456049898396ba7af80、auth aa3dbb3c6d78516c584fc9421c42c066f5e13c6e 精确相符。高密度66收藏/6文件夹/12独立入口、84.7KiB gzip、图标壁纸双会话、HTML导入预览/JSON HTML下载、真实浏览器通过。实际复核1440与390截图发现九宫格仅整体打开目录，与用户截图直接访问差距；本轮小修：浏览模式mini图标直接打开对应收藏/子目录，标题进入完整文件夹，编辑模式保持排序；按hostname稳定彩色本地fallback、保留上传图标。新增真实点击popup并拦截明确用户触发的fixture导航、9图断言及返回目录测试；其余自动请求仍0。无新依赖/数据库迁移。最新提交CI待验；W2仍待跨容器拖拽、自由尺寸、真实导入样本/图标配置与W3宿主正式挂载。

45bd772 HTTPS48784675549/job日志真实通过，artifact16523240150实际下载复核1440/390壁纸桌面，gzip87009B（85.0KiB），冻结两锁 audit0；图标直接popup已验。W2 本轮实现编辑模式文件夹/上一级明确投放区、跨容器移动（同桌面，保留原ID和尺寸，模型原子拒绝循环/深度）、卡片独立宽1–4高1–3格，指针拖动右下角/方向键调整，CSS Grid响应式逻辑跨度，移动端宽最多2格；仍采用自动排布，非任意xy自由定位。增量0003列、旧记录默认尺寸、JSON兼容、真实PG重启恢复断言及双会话真实浏览器拖入/移出/尺寸测试候选。新增依赖0；本机尚未迁移。正式宿主入口下一切片，保留HTTPS/安全门禁。新CI待验。

W2/W3 宿主入口第一切片：新增独立无数据的 webdeck.bookmarks 0.1.0 注册包，复用原安装启停卸载，左侧品牌下概览上显示有效启用入口，服务端 GET /api/webdeck/entry 复核本机与安装状态，固定操作者 LIFEOS_WEBDECK_ORIGIN HTTPS origin，正式页面可打开真实独立服务；未配置明确提示。无公网开放、无代理、无任意 iframe，保留 HTTPS/Secure/SameSite 与 XFO/CSP；当前 HTTP LifeOS + 独立 HTTPS 的完整内嵌仍未实现（后续验证安全同站HTTPS或受信宿主适配）。入口卸载不触碰独立PG，独立客户端可继续运行。新增真实宿主安装/启停/顶部入口/链接/禁止跨来源/卸载测试候选；此宿主测试只检查独立服务链接，不冒充实际跨服务嵌入。最新CI待验。

b11bbc0 五项 CI 实际成功：Foundation48786194416 470/470、W0 48786194364、PG48786194459、HTTPS48786194415、Business48786194404/job149987077456，实际安装启停入口/卸载成功，artifact16522916946 下载并复核正式入口截图。当前切片新增可选同站 HTTPS、不同 hostname 的 WebDeck /embed（精确 CSP frame-ancestors，Fetch Metadata same-site iframe；默认独立页 XFO DENY；保留 secure/Lax、原 Host/Origin/CSRF 与 PG 权限）。LifeOS 服务端配置 LIFEOS_WEBDECK_PARENT_ORIGIN + LIFEOS_WEBDECK_ORIGIN，WebDeck WEBDECK_EMBED_PARENT_ORIGIN，新增独立 loopback-only TLS shell gateway（固定 Host、同源请求、固定 loopback upstream、清除 forwarded/cookie，不改原HTTP API授权）；同一React独立页面、右侧 iframe、独立打开。两主机名须属于同一 schemeful site、DNS/hosts 指向本机、真实证书可信；HTTP继续独立打开。新增实际鼠标尺寸1列1行+第二context持久化、实际Next/PG/Chromium HTTPS嵌入登录/CRUD、host-only cookie、同站恶意frame CSP阻断、停用卸载边界等专项候选；新 CI 尚未通过。无新依赖、无数据库迁移。物理设备、真实用户配置和自由xy仍待验。

79bd00d 最终五项CI实际成功，Foundation471/471、HTTPS48788167219/job149993849864 完整安全内嵌与真实鼠标 resize、artifact16524601945已复核；Business48788167179 attempt2/job149996386057 原插件及天气HTTP200，首次503系瞬时失败，未改验收。合并前发现原静态报告 frame-ancestors 仅HTTP shell，HTTPS宿主必然被拒；仅添加显式配置且验证过的精确HTTPS父origin（保持原HTTP、独立静态origin、sandbox、script/connect/form限制）。新增三插件真实HTTPS Chromium回归：静态报告、AI历史/收件箱/任务、网络预览取消、虚构家谱创建编辑与3D、启停、恶意同站来源拒绝及截图。实际新CI待验；不开发新业务、不加依赖/迁移。正式本机证书/DNS/数据库部署待执行，停止新增功能。


## 产品形态补充验收（2026-12-12）
2026-12-12 用户明确调整：WebDeck 是 LifeOS 标准业务插件，统一由插件中心管理安装、启停、升级与卸载。取消独立 WebDeck 浏览器扩展/MV3/新标签页替换、独立扩展权限与打包任务。未来 LifeOS 整体浏览器扩展形态仅作为待用户批准的候选，由宿主统一提供权限、生命周期与入口；WebDeck 通过标准插件接口接入。实际重构并移除独立产品相关架构；保留业务数据、功能与安全边界。
P0 门禁仍为真实数据库、认证、插件生命周期及本机验收；独立浏览器扩展不再是任何阶段的交付门禁。

## 插件中心交付协调专项（2026-12-12，候选）
- 用户明确批准集中插件发现、安装/更新、依赖与部署、导航、PR/分支/CI/Chromium、问题待办和多窗口交付；复用现有 Supervisor/页面/API，采用 1Panel 分层表格与详情抽屉。基线 main a24950e6，#130/#132/#133 已合并，联合 Business 48857480769 attempt2 通过；此前 response.text() 偶发超时仍为已知风险，main tree bd75ed68 与验收树一致。
- 在途 #134–#137 为 WebDeck 标准插件实际迁移，#137 涉及 plugin-center、app-install-guide、API、CSS；本专项独立分支 product/plugin-delivery-center-p0，仅在插件中心接入新增交付 Tab，不接管 WebDeck 的业务/服务修改。整合时保留 #137 生命周期接口和本 Tab，公共文档由集成窗口协调。
- 候选：交付任务按插件、窗口、优先级、状态、PR 与人工验收记录；同插件多窗口进行中/阻塞提示、全局 revision 防覆盖；固定公开仓库 GitHub 只读查询 PR 当前 head、CI 和实际 job step 结论，人工验收与 CI 分离，提交变更时提示复核。私有 .kernel-delivery 记录独立于安装/卸载，无 GitHub 写入、凭据、任意命令或 DB 变更。核心与 Chromium 新增测试待实际 CI。
- P0：①本候选真实核心/typecheck/build/Chromium、跨窗口冲突与四视口验收；②统一生命周期总览、所有插件安装/依赖/运行环境/初始化与更新适配，待 #137 迁移稳定后实现，保留显式授权和备份；③补齐分支/PR 自动发现、验收证据历史与交付全局摘要，保持状态与来源真实。P1 视觉与历史增强；P2 停止无关功能。用户 Mac 和 GitHub 实际网页查询尚未运行确认。

## 插件生命周期统一总览（2026-12-12，P0 独立候选）
- 基线 main a24950e6；#137 0524ca9 原生单宿主五项 CI 已通过，分支历史仍较主线落后；#138 c67f2d5 核心 480/480、Foundation/Chromium 交付记录验收通过，Business 待核。本窗口 product/plugin-lifecycle-overview-p0 仅重构统一目录，复用当前 /api/plugin-catalog、/api/plugins、启用快照、原安装/服务操作及 ProductShell。合并协调须保留 #137 与 #138 的 plugin-center 变更，禁止直接覆盖共享文件。
- 候选统一展示已登记/已发现、安装版本、注册包可用版本/更新回滚、依赖与导航、真实健康观测、WebDeck DB 检查缺失或运行证明，按来源/状态/名称筛选，详情抽屉跳转原操作入口。管理操作仍由原 Supervisor、token 和二次确认约束。未新增自动初始化、安装器或升级执行器；数据库初始化与其他插件环境专项仍待 #137 迁移完成后逐项补齐。
- 新增纯逻辑及 Chromium 断言，待真实 CI、浏览器截图与 Mac 本机验收。P0：统一三窗口集成后复验全量；P1/P2 暂停。

## P0 最终本机交付及缺口核查（2026-12-12）
- 主线 70c61d8 Tree 03ba231，Foundation 48942136419 实际 481/481、交付协调、并发保护、生命周期抽屉通过。#137/#138/#140/#139 均已合并；#142–#145 清理独立服务并统一部署文档。#149 cbc34cf Foundation/HTTPS 成功，Business 48941855210 job150528506531 再现 network-workspace-browser-smoke.mjs:44 response.text() 等待 300s 超时；已请求原失败任务重跑。#149 由原窗口负责，当前分支不覆盖其组件。
- 本候选仅消除网络 fixture 对真实 POST 响应的二次 CDP body 读取；保留真实确认、HTTP 200、页面完成（开始按钮重新可用且无执行响应错误）、同一 ID/revision 持久化报告、移动及停用门禁，GET 有明确超时。CDP 等待的深层原因尚未完全证实，需实际联合 CI。生产网络探测、认证、锁、数据库均不变。
- 生命周期详情补齐实际观测时间、未安装/未观测的明确状态、各插件独立数据库适用性和部署检查指引；复用现有业务 recipe、运行健康和原只读预检，不自动执行命令、访问外网、初始化或迁移；新增 Chromium 检查。统一初始化/升级执行仅现有固定受信注册包可用，其他插件生成/刷新及 PG17 初始化仍需显式终端操作，自动发现和验收不可变历史仍缺。真实截图与新 CI 待核。
- 本环境 Linux，无法访问用户 Mac 的工作区、证书、数据库、进程及真实浏览器；不宣称实机通过。正式本机使用 docs/SETUP.md#webdeck-正式本机部署；先核对工作区及备份可恢复，再冻结依赖、原私有环境只读预检、构建、统一 HTTPS 启动和实际浏览器回归。#149、候选 CI 与 Mac 实机验收优先，P1/P2 暂停。不要为验收建立真实账号或收藏，使用既有数据或明确授权的隔离 fixture。

- 本轮复核：#149 cbc34cf 原三项 CI 已通过，Business 48941855210 attempt 2 实际网络诊断与三插件 HTTPS 回归通过；#150 a711d84 Foundation 48944436997、Business 48944437013 成功，core 481/481，实际 GitHub live、Chromium 生命周期及网络收据通过；独立 AI live probe HTTP403，#158 已由其他窗口处理。main 94a4229 已合入其他窗口变更；#149 41e8b77 对齐主线，本候选保留其代码和文档，并等待最新联合 CI。未接触个人 Mac、真实证书与 PG17 数据，禁止声称本机验收完成。P0 仅顺序合并、主线核验及 Mac 实机只读预检；P1/P2 停止。
