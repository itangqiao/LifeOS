# LifeOS — 当前开发交接

## 2026-12-13 · 知识精读 Whisper 时间轴验收修复

- 根据实际解码的 PCM 时长校验输出字幕。仅把不超过两格 Whisper 时间戳的末尾量化差收齐到音频边界；大幅越界直接失败并给固定提示，不写档、不修改历史数据。
- Mac 隔离复现：255.276 秒合成普通话样本输出 278.400 秒，修复后明确拒绝并清理；约 12.764 秒短样本完成并存档，最长时间戳 12.763 秒。保留归档满后仅重试保存的回归，修正该测试 PCM 夹具时长。联合 551 项测试通过；生产构建与类型检查在相同生产代码上通过。
- #170 为草稿。上传此修复后需复核最新 GitHub CI、实际浏览器和真实人声的 Mac L3；合成样本不能证明真实人声准确率或峰值资源。独立原生产物与运行中卸载另行验收。

## 2026-12-13 · #171 对齐知识精读功能分支

- 对齐 #170 `20bd890`，保留 3 个薄 HTTP 路由适配，把处理函数、测试、夹具和专项文档放回知识精读插件。保留历史档案只读、时长拒绝、精确读锁 409、取消收据和状态灯，不恢复退役接入。
- 隔离 Mac：冻结安装、547 项测试、类型检查、生产构建和 Chrome 158 桌面验证通过。浏览器覆盖冷开重试、三个 GET 的真实目录锁争用、历史只读、字幕导入、状态灯、失败收据刷新、停用与显式清理。验证使用合成夹具和独立目录，未使用真实用户数据。
- #171 本次只整合到 #170 草稿分支，不发布到 main。安装包仍为静态标记；独立运行产物、受信注册、运行中卸载与子进程回收、保留历史后重装仍须单独验收。

## 2026-12-13 · 链接驱动采集与状态灯 P0 切片

- 用户批准 #170 原分支实施，#171 保持独立叠加，协调评论 7671571328。基线 384219b 四 workflow 全部 success，545/545 已验；本切片为新变更，必要 CI 尚待执行。
- 删除得到大脑专用扩展、桥接、人工导入入口；archive 拒绝新 Biji 记录，保留旧档案及读取校验、原文、摘要、来源、去重、卸载保护。测试用隔离旧格式磁盘 fixture 验证重启和读取，不再通过已退役接口写入。
- 链接校验与去重先行；本机字幕解析、Whisper 任务真实状态驱动灯色、可展开原因、进度及由既有 createdAt/updatedAt 推导的最近收据耗时。禁止模拟远端探测/转写进度。字幕导入与本地媒体仍由用户明确提供，云端未接通，不宣称全自动。
- https://open.bilibili.com/doc/ 未确认公开通用字幕读取权限；远端阶段黄灯。Groq 官方 https://console.groq.com/docs/speech-to-text 与 /docs/rate-limits 确认正式 ASR API、免费单文件25MB、每小时7200/每日28800音频秒（账户为准），仍需核实账户免费层、媒体来源及外发授权；不得引入低额度服务、Cookie/私有 API 或收费请求。
- 下一步仅核验新 CI 和 Chromium 实际截图、#171 集成；设计受控 Provider 调度与正式授权字幕检测，具备免费账户及外发授权后实现 Groq→Whisper；真实 Mac L3 待终端。保持 Draft，不合并。

## 2026-12-13 · 插件物理隔离 P0

#171 64c2900 CI 49058378732 core 544/544、冻结安装、typecheck、build、OCI 通过；实际 Chromium 转写失败后刷新等待添加链接超时。仅针对明确锁竞争 GET 409 和测试初始化顺序作修复，保留所有原断言；新 CI 待证。#170 c02f5dc 四个 PR workflow 成功，保持 Draft。

基于 #170 固定 head c02f5dcd02bf18b5dce8ac637e0a97a8539d4c02 的独立叠加候选。试点迁移、Workspace 包、边界检查及剩余门禁见 [专项](workstreams/plugin-physical-isolation.md)。保留在途 #170 原分支和数据契约；CI/真实运行产物卸载/Mac 待验证，禁止提前合并。

## 2026-12-13 · 知识精读 P0 分支候选

基于主线 5860808 和 feat/knowledge-reading-p0 原切片。734d746 的 Foundation #799 core/scope/application/OCI 成功。第二阶段扩展 0.2.0 已开发用户主动发送到本机导入预览，保留手动生成、来源核对、明确确认，未扩大服务端 API 权限。新提交的 Chromium/CI、扩展真实加载及 Mac 既有笔记联合验收待完成；不重复生成、不提早开 PR。真实网页已单次生成并读取原文和笔记。宿主、私有存储、可选采集助手、桌面 UI 及回归脚本已实现。专项 11/11、类型检查通过，本地全套 517/527，10 项回环监听 EPERM。默认构建未取得结果，Chromium 本地启动受限。P0 继续核验分支 CI、实际助手到本机入库及重启。真实联用通过前不提 PR。P1/P2 暂停。详见 [专项](workstreams/knowledge-reading.md)。

## 2026-12-13 · #168 个人项目轻量化集成候选

本地集成基线 main `2869d5eb`（含 #163/#164/#166）。保留 #166 双标签真实写锁、旧写入拒绝及便签草稿保护，以及既有安全/生命周期断言；使用 1440×900 浅色桌面。旧 #168 `84355b03` 的 AI 历史 Chromium 在直达页等待不存在的主题单选按钮。候选在隔离浏览器进入页面前初始化正式主题键，直接断言历史/收件箱根主题；不改变正式页面或安全门禁。新联合树尚未运行 GitHub CI。

## 2026-12-13 · Skills P0 首页并发写保护候选
- 基线 #163 `798f0664`，独立叠加分支，其他窗口及 main 不修改。原存储逻辑隔离 Node RED 复现：A 新增待办后 B 从旧快照保存便签，断言 0 !== 1；Chromium 本地导航受管理策略拦截。候选使用同源 Web Locks、锁内原始快照比较、既有校验及更新函数；冲突拒绝写入、载入最新记录、取消旧视图排队操作，保留便签草稿及明确重试，存储键/格式不变。不支持 Web Locks 时暂停写入。旧版本已打开的标签页不遵守新锁，部署后需全部刷新。
- 隔离模型四项 node:test 与该模型 TypeScript 检查通过；新增正式 Business Chromium 双标签页回归、原异步保存等待，完整 CI、浏览器实测、Mac、性能分析待验。补充异步保存等待、进行中禁用重复新增、失败草稿可查看已保存便签/明确放弃，以及真实双页同时写入竞争断言；模型和测试 Git blob 与本地通过的文件一致。Draft #166 为触发既有 CI 暂以 main 为目标，差异仍包含 #163，禁止提前合并。P0：已接入 #163 `6084a77` 已验候选（main `90c49e6`），保留 #164/#165 及共享门禁；#163 尚未合并，#166 新联合树完整 CI 和 Chromium 待验，禁止提前合并；P1：测量首页时钟触发的重渲染，确认收益再拆分；P2 暂停。未触碰用户数据，禁止擅自合并。

## #164 集成候选（2026-12-13）

- 固定 b02521b 已通过 Foundation 49006401504（491/491）及 Business 49006401425；16 张历史隔离截图 16630971210 已复核。独立 AI live probe HTTP 403（原非阻塞），PG17 认证工作流未命中；真实 Mac 数据仍待验。
- 当前集成以 main 2ef5498 为基线，完整保留 #161/#162/#165；网络默认原生入口、静态报告及跨窗口停用断言与插件菜单操作合并。#163 仍独立，迁移后的 Workbench 需保留 section/设置/日志入口。
- 1440 主桌面深浅、1280 基本回归；插件视觉默认 10 张，LIFEOS_MOBILE_VISUAL=1 恢复原四视口 16 张；业务与安全断言保持。独立家谱等专项测试由归属窗口协调。移除临时 Business push 触发，现有 PR #164 触发联合 CI，保留网络归档及 feature 路径。最新联合树 CI/截图待验，保持 Draft，不合并。

## P0 插件管理界面精简候选（2026-12-13）

- 基线 `5a52bf3`，独立 `feat/plugin-center-compact-p0`；#161 网络 UI、#84 pg-boss 保持独立。#161 与本候选在 Business 浏览器测试和共享文档有交集，集成时逐段合并。旧 `feat/plugin-management-ui` 已落后 528 提交，不复用。
- 三个常驻 Tab：已安装、插件目录、可用更新；安装包与可信内置目录分离，现有更新/回滚凭据保留；已安装列表四列、原生详情抽屉、低频停用/卸载/开发者预览收进更多。系统设置接管服务、权限、动态工具、交付协调；操作日志接管运行、卸载事务与任务，相关详情有跳转。原插件 API、认证、数据库和数据处理语义不变。
- 已同步浏览器选择器，新增四视口双主题及详情/目录/更新实际 Chromium 归档候选（16 张）。当前执行环境 GitHub DNS 不可用，无法克隆及本地构建；通过 GitHub connector 提交候选，Foundation 分支 CI 待最终结果，Business 与真实 HTTPS/PG17 回归仍待。禁止将候选标为通过，先验证截图与全部必要测试，再提交 PR；不改 main、不接触个人 Mac 或数据。
- P0 下一轮：核对最终分支 SHA、Foundation 实际各 job/截图，修复失败；协调 #161 的 Business 测试与文档，完成三插件及 WebDeck 回归后提交 PR。P1 仅根据真实截图打磨；P2 暂停。

### 6294580 实际复核及最小修复

- Foundation 49005129102 四项已成功，PR 专属 GitHub 交付 probe 跳过；core 491/491，application job 150732023942 实际 Chromium 生命周期、保留重装/清除、任务授权/取消、跨窗口冲突均通过。原始 artifact 16629488879 已下载并校验 SHA-256 `f6a57564bc6a15f0636bdeff44607b449726d6e453c35b5df92c474e8af192b1`，16 PNG 全部实际人工复核；320/390 表格按现有设计横向滚动，桌面及抽屉无明显截断。目录内部 ID 和准备命令仍常驻，已收纳，保留查询及详情。旧证据仅属于 6294580，后续提交须重新验收。
- #163 32ac419 的实际 root components 守卫禁止原新增 plugin-admin-tools.tsx；新组件及 hook 分别移至 src/features/plugin-management/components 与 hooks，保持现有依赖与业务逻辑。#161/#162/#163 已写入 PR 协调说明（评论 7656864058/7656864562/7656865066）。共享 Business 脚本需同时保留网络与管理门禁；#163 的 app/page.tsx、迁移后的 Workbench 需保留 section 及真实入口。未改并行分支或合并。
- Business workflow 原仅 PR/手动触发，连接器无 dispatch；为遵守先验收后开 PR，本候选新增精确专项分支 push 触发，保留原测试和归档。最终 Foundation、Business、真实 HTTPS/PG17 适用 workflow、截图及联合树待证。若需撤销临时触发须在最终 PR 重新完整验收。

## 2026-12-13 · 网络专项正式集成与桌面验收政策

用户明确授权正式集成：#161 head 0a2a083 → main 202cbd5；#162 head 18cdd2e → main c0dee1e。已通过的 P0/P1 CI、24/33 张隔离截图与历史证据保留；P1 合并前核对已通过 CI 的候选和新集成候选 17 个相关文件 blob 一致。主线合并后 Foundation 49009953571 尚待最终结果。#163 在途，由其负责窗口协调文档、目录、共享脚本；尚未联合合并。仅桌面端政策候选：1440px 深浅四视图截图 + RIPEstat 详情（9 张），1280px 布局及功能回归；原移动测试通过 LIFEOS_MOBILE_VISUAL=1 独立选择，现有响应式代码保留。业务、数据、权限、隐私及安全门禁不变。新规范/测试候选待完整 CI，其他专项旧手机视觉脚本由归属窗口按同一规范逐步调整。P0：核验主线、新规范 CI、协调 #163；P0 本机：用户 Mac 私有工作区与备份只读检查、既有部署预检、冻结构建及真实桌面诊断，需实际 Mac 执行权限，当前环境未触达。历史趋势及新增功能暂停。

## 2026-12-13 · P1 首轮实际验收与窄屏整改

#162 固定 head 261aaf2，main 5a52bf3，实际 CI checkout edbf1e1。Foundation 49004265827 5/5 jobs、core 491/491（0失败/跳过）；Business 49004265851 job150727995266 成功。归档 16629910547 已下载、校验并评审 32/32 张（四视口×两主题×四视图）；16组桌面 Tab bottom 343.5px，2px 对齐、原 P0 权限和真实 runner、隔离 Globalping 部分/离线/缺失样本/多 ASN、零额外跨域及非 GET 请求断言通过。既有 core 验证 ASN 前缀归属、多 ASN、授权与私有 IP 排除、Globalping 有界解析和无授权不请求；浏览器仅使用隔离样本，未对真实第三方 API 发起新增测量。实际 320px 截图发现地区表格/ASN 路径横向截断缺少提示，RTT 单位换行。已局部增加窄屏滚动提示、数值不换行，新增对应浏览器滚动和样式断言；代码至 fcab8c3，新 head 待 CI/32 张截图复核。#161 固定 0a2a083 与 main 不变，两 PR Draft，禁止提前合并。真实 Mac、实际授权第三方探测及 RIPEstat 正向展示专项浏览器样本尚未验收；历史趋势暂停。

## 2026-12-13 · 网络诊断远端 P0 验收与 P1 候选

#161 固定 head 0a2a083 已通过完整 CI、491/491 核心测试、24 张真实隔离 Chromium 截图评审、480px 首屏（12 组 343.5px）及 2px 对齐。实际证据见 PR comment 7656502072 与 docs/workstreams/network-diagnostics.md。保持 Draft，不合并。P1 独立依赖分支仅展示现有 ASN、Globalping 收据，新增隔离测试；新 CI/32 张截图待验，个人 Mac 和真实第三方探测尚未验证。后续只修实际失败，保护原授权/数据，P0 正式集成后再核验 P1 差异及全量门禁。历史趋势暂停。

## 2026-12-12 · 网络诊断 UI 产品化 P0（候选，未验收）

用户重新授权网络专项。基线 bee0aa7，复核 main 5a52bf3 仅首页 #160 改动，无文件重叠。#84 保持暂停。独立分支 refactor/network-diagnostics-visual-p0。入口默认实时诊断，原静态报告保留；核心指标、逻辑观测拓扑、实际阶段、协议矩阵、DNS/HTTPS 采样条形、逐跳 RTT/丢包、节点详情抽屉及折叠原始证据已提交。真实逐跳只展示返回的 TTL/IP，缺失断点、不以零代替；逻辑图虚线，回程不推断；任务采集返回与探测成功区分。继续使用原任务收据、确认、取消、停用权限；无数据库、采集、外部请求或依赖改动。
- 参考 PingPlotter Trace Graph、ThousandEyes Path Visualization、Grafana Time series；地区探针后续参考 Globalping。现有依赖无专用图表库；当前有限逐跳与条形优先 React/SVG/CSS，复杂长期趋势和地图再评估 ECharts/其他成熟库、许可、体积及锁文件协调。
- P0 待验收：实际 CI 构建/类型检查、真实 runner 确认及收据重开、隔离浏览器图表 fixture、1280/1440/390/320 深浅主题截图（明确虚构测试地址，禁止上传真实 IP）、缺失 RTT、节点键盘关闭、停用清理。浏览器脚本与业务 workflow 已改，尚未实际执行或下载截图；Mac 仍未触达。
- P0 后续：按截图改进信息层级与参数/结果 Tab、进一步核实多目标成功矩阵与阶段计划、详情结构化展示；P1 仅在 P0 通过后推进 ASN/Globalping、历史趋势。禁止伪造测量、提前合并或新增业务采集权限。保持原本机交付任务独立。

## P0 最终本机交付及缺口核查（2026-12-12）
- 主线 70c61d8 Tree 03ba231，Foundation 48942136419 实际 481/481、交付协调、并发保护、生命周期抽屉通过。#137/#138/#140/#139 均已合并；#142–#145 清理独立服务并统一部署文档。#149 cbc34cf Foundation/HTTPS 成功，Business 48941855210 job150528506531 再现 network-workspace-browser-smoke.mjs:44 response.text() 等待 300s 超时；已请求原失败任务重跑。#149 由原窗口负责，当前分支不覆盖其组件。
- 本候选仅消除网络 fixture 对真实 POST 响应的二次 CDP body 读取；保留真实确认、HTTP 200、页面完成（开始按钮重新可用且无执行响应错误）、同一 ID/revision 持久化报告、移动及停用门禁，GET 有明确超时。CDP 等待的深层原因尚未完全证实，需实际联合 CI。生产网络探测、认证、锁、数据库均不变。
- 生命周期详情补齐实际观测时间、未安装/未观测的明确状态、各插件独立数据库适用性和部署检查指引；复用现有业务 recipe、运行健康和原只读预检，不自动执行命令、访问外网、初始化或迁移；新增 Chromium 检查。统一初始化/升级执行仅现有固定受信注册包可用，其他插件生成/刷新及 PG17 初始化仍需显式终端操作，自动发现和验收不可变历史仍缺。真实截图与新 CI 待核。
- 本环境 Linux，无法访问用户 Mac 的工作区、证书、数据库、进程及真实浏览器；不宣称实机通过。正式本机使用 docs/SETUP.md#webdeck-正式本机部署；先核对工作区及备份可恢复，再冻结依赖、原私有环境只读预检、构建、统一 HTTPS 启动和实际浏览器回归。#149、候选 CI 与 Mac 实机验收优先，P1/P2 暂停。不要为验收建立真实账号或收藏，使用既有数据或明确授权的隔离 fixture。

- 本轮复核：#149 cbc34cf 原三项 CI 已通过，Business 48941855210 attempt 2 实际网络诊断与三插件 HTTPS 回归通过；#150 a711d84 Foundation 48944436997、Business 48944437013 成功，core 481/481，实际 GitHub live、Chromium 生命周期及网络收据通过；独立 AI live probe HTTP403，#158 已由其他窗口处理。main 94a4229 已合入其他窗口变更；#149 41e8b77 对齐主线，本候选保留其代码和文档，并等待最新联合 CI。未接触个人 Mac、真实证书与 PG17 数据，禁止声称本机验收完成。P0 仅顺序合并、主线核验及 Mac 实机只读预检；P1/P2 停止。


## WebDeck #142–#145 标准插件交付与本机验收（P0）

WebDeck 入口状态修正：启用不等于入口就绪。基于 eae002d，专项测试 18/18、类型检查、生产构建通过；Chromium 模拟入口和宿主响应验证 HTTPS 缺失、地址不匹配、503、就绪、管理行重试。P0 待本机真实 HTTPS/PG17 与既有账号验收，P1 观察服务状态变化时重新探测，P2 暂停扩展。未接触实际数据。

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

基于 5c6e61a，仅调整文件类卸载提示。纯函数测试 3/3、生产构建及类型检查通过；隔离 Chromium（1280、390）模拟 WebDeck、家谱、父子插件，六组均在最终确认前取消，未发出写请求。P0 待集成复核；P1/P2 无新增操作。没有进行实际卸载或验证数据库内容。

## WebDeck 原生交付与旧架构清理（P0）
- 清理提交 `8768db6` 首轮 CI 实际报 TS2305：`scripts/plugin-serve.ts` 仍引用已删除的 iframe 父域辅助函数。修复为仅允许显式 `LIFEOS_HTTPS_ORIGIN`；Business 回归直接启动真实统一 HTTPS 宿主，取消独立测试代理，保持其他三插件静态报告和恶意祖先拒绝断言。新 SHA 仍需完整 CI。
2026-12-12 #137 5e44ca4 五项 CI 全绿；真实 PG17/HTTPS Job 150242010229 验证既有账号、原生 React、无 iframe、单一 HTTPS、无独立监听、启停重装。基于该验收删除独立服务、构建和 UI 回退，原生为唯一生产模式。LifeOS 启动时配置 LIFEOS_HTTPS_ORIGIN、LIFEOS_HTTPS_KEY、LIFEOS_HTTPS_CERT；保留 WEBDECK_DATABASE_URL、WEBDECK_AUTH_DATABASE_URL、WEBDECK_AUTH_SECRET 和离线初始化/迁移/预检，旧 WEBDECK_ORIGIN、WEBDECK_TLS_*、LIFEOS_WEBDECK_* 不再作为产品入口（旧 managed 配置明确提示迁移）。保留两套 PG 运行角色和所有数据；原用户重新登录，不自动迁移 cookie。统一宿主代理仍剥离非插件请求 cookie，固定插件 API 接管认证。独立 React/esbuild 锁与构建删除；Playwright 固定版本作为纯测试依赖，原有真实拖拽/导入导出/移动/尺寸等用例迁到原生生产 launcher，同一既有账号数据进行停用/重装/端口保护回归。保留隔离旧认证路径仅用于兼容回归，生产不暴露；保留唯一实际需要的 Better Auth/PG 驱动及离线操作工具。新 SHA 必须完成全量 CI 和真实截图，未通过前保持 Draft，禁止删库/提前合并。


## 2026-12-12 · 本地安装结果核对

基于 ee03b93，仅涉及本地安装确认。生产构建和类型检查通过；Chromium 模拟了写后断线、迟到的旧轮询、同名异 ID、错误回执、列表不可用后恢复和正常确认，未实际安装。P0：复核插件相关 PR 集成与 CI；通过后暂停。P1/P2 暂无。

## WebDeck 原生迁移实际 CI 故障修复（P0）
- 5a90e9a HTTPS Job 150230926356 的最终日志：真实 PG17、预检、旧认证与新同源认证策略、独立 Chromium、旧宿主生命周期全部通过；19:11:41 输出旧宿主通过后直到 19:25:58 超时取消，未出现原生 Chromium 完成日志。首个无界等待为旧 gateway.close，修复 fixture 显式关闭连接、10 秒关闭上限及阶段日志，保留旧会话隔离/登录和全部断言。79d71d4 的 HTTPS 尚未返回最终结果及截图。生产模式保留，待新 CI 证实原生 launcher 和真实浏览器通过后再删除兼容层。未修改用户数据。

## WebDeck 生产宿主收敛候选（P0）
- #137 5a90e9a：实际主构建、PG17、core、OCI、家谱、四插件生命周期回归通过；Foundation browser tool apt Microsoft 403、Business Open-Meteo 503 已针对原 Job 重跑。外部 AI 来源 HTTP403 保留。原生 HTTPS Job 尚未确认完成。
- 新切片：LifeOS launcher 原生模式 LIFEOS_WEBDECK_NATIVE=1 + LIFEOS_HTTPS_ORIGIN/KEY/CERT，固定同源 HTTPS handler，无独立 WebDeck 监听；复用原随机凭证控制面、有效启用、专用 DB 角色、真实健康、停止/重启、停用自动停止及原账号数据。只读预检可检查单一宿主 TLS/PG17。新增真实生产 launcher Chromium 迁移验收候选，未经新 CI 禁止切默认或移除旧隔离兼容路径。无需独立 UI 产物的原生 runtime 保留现有固定 auth 依赖和许可。用户本机未访问，未修改用户数据。

## WebDeck 标准插件联合候选（P0）
2026-12-12 P0 独立联合候选：基线 #132 00b94ee（含 #131 main b8d7578、#130 d1ae954），合入 #133 3ddea07 的只读预检、#134 ec230a0 已通过四项 CI 的宿主限制、#135 3739b4d 的原生组件与根依赖候选及 #136 b9d62a4 的同源认证策略。保留 #132 注册安全凭证、#133 证书/PG17/角色预检和双方真实测试；处理 http-smoke 预检 parent 配置及原生身份测试冲突，删除旧 UI 源码副本与 npm 独立 start。联合候选已接通固定 HTTPS 宿主 handler 与 Next 原生组件，真实 fixture 增加原生登录、旧数据、双页面、同站拒绝、停用/保留卸载重装；尚未验证新 CI，生产 launcher 统一原生模式与服务控制仍待接通，禁止提前合并或删除数据/认证/隔离服务。此集成候选尚未验证新 CI。P0 验证依赖、根锁与真实 PG/HTTPS/Chromium，安全等价后删除临时构建和服务；P1/P2 暂停。


## GitHub 交付证据 P0（独立 C 候选，2026-12-12）
- 基于 A 291fd03；通过 GitHub 实际 REST 读取 #138 c67f2d5 及 head_sha Actions 列表，字段、仓库与 job attempt endpoint 符合现有查询契约；本地 Linux 容器 api.github.com DNS 失败，未冒充站内 live 成功。
- 新增独立 CI live probe 使用真实公开 GitHub、固定仓库/PR 精确 SHA、当前运行结果，外部可用性独立呈现；无 token 或 GitHub 写入。真实 Chromium 增加显式 UI fixture 核对 head/attempt、workflow 与 browser step 结果分离、503 清空旧证据；fixture 明确不是 live。原本跨窗口 revision CAS 已通过。新 CI 待验；合并前须实际读取 live job 日志，避免把 continue-on-error 的 workflow 总体状态误作成功。
## #138 联合 CI 复验（2026-12-12）
- c67f2d5 Foundation 48866250685 成功，480/480、真实 application job150270233491 交付持久化、筛选、抽屉、跨窗口冲突、旧 revision 拒绝通过；Family 48866250745 成功。Business 48866250674 job150270233058 在原家谱 fixture line68 遇到 store locked；此前网络实际 runner 已通过。仅将 fixture 的 FilesystemSupervisor 使用与 Web API/网络 fixture 相同的 500ms 有界等待，保留所有断言、不修改生产锁和业务数据。新 CI 待验。
- B 独立 #139 072593d 复用统一目录和现有状态接口；C 核实真实 PR/Actions REST 结构，当前 Linux 容器 api.github.com DNS 不可用；站内实际 live 查询需 CI。#137 保持独立集成窗口，禁止覆盖共享文件。
## P0 实际 CI 与并行协调（2026-12-12）
- #138 e25fb73：Foundation 48865098456 核心 479/479、typecheck/build 已通过，application job150266122024 在详情抽屉交付状态 accessible name 精确匹配失败；新增显式 aria-label，保留原 selectOption 断言。OCI job150266121592 在 Docker Hub auth.docker.io 拉取 busybox 认证请求超时，不修改执行器或放宽门禁。Business 48865098457、Family 48865098537 通过。新提交 CI 待验。
- 安全审查：更换已保存任务的插件/PR 必须清空旧人工验收与证据并重新记录，服务端与 UI 双重校验；拒绝后原记录保持完整，补核心测试。此前私有权限、symlink 拒绝、revision 并发及真实 head 查询 fixture 均通过；真实 GitHub 页面查询尚待。
- #137 0524ca9 五项 CI 成功，HTTPS job150248210646 真实原生单 HTTPS 宿主、旧账号/数据、React UI、启停/重启、停用自动停止与保留重装通过。#137 base 仍早于当前 main，保持 Draft，由迁移窗口负责对齐和清理；本专项暂不改共享生命周期接口。P0：先验收 #138、协调 #137 最新基线与最终合并，再整合生命周期总览、实际部署状态；不新增业务。Mac 本机未验。
## 插件中心交付协调专项（2026-12-12，候选）
- 用户明确批准集中插件发现、安装/更新、依赖与部署、导航、PR/分支/CI/Chromium、问题待办和多窗口交付；复用现有 Supervisor/页面/API，采用 1Panel 分层表格与详情抽屉。基线 main a24950e6，#130/#132/#133 已合并，联合 Business 48857480769 attempt2 通过；此前 response.text() 偶发超时仍为已知风险，main tree bd75ed68 与验收树一致。
- 在途 #134–#137 为 WebDeck 标准插件实际迁移，#137 涉及 plugin-center、app-install-guide、API、CSS；本专项独立分支 product/plugin-delivery-center-p0，仅在插件中心接入新增交付 Tab，不接管 WebDeck 的业务/服务修改。整合时保留 #137 生命周期接口和本 Tab，公共文档由集成窗口协调。
- 候选：交付任务按插件、窗口、优先级、状态、PR 与人工验收记录；同插件多窗口进行中/阻塞提示、全局 revision 防覆盖；固定公开仓库 GitHub 只读查询 PR 当前 head、CI 和实际 job step 结论，人工验收与 CI 分离，提交变更时提示复核。私有 .kernel-delivery 记录独立于安装/卸载，无 GitHub 写入、凭据、任意命令或 DB 变更。核心与 Chromium 新增测试待实际 CI。
- P0：①本候选真实核心/typecheck/build/Chromium、跨窗口冲突与四视口验收；②统一生命周期总览、所有插件安装/依赖/运行环境/初始化与更新适配，待 #137 迁移稳定后实现，保留显式授权和备份；③补齐分支/PR 自动发现、验收证据历史与交付全局摘要，保持状态与来源真实。P1 视觉与历史增强；P2 停止无关功能。用户 Mac 和 GitHub 实际网页查询尚未运行确认。
## 插件生命周期统一总览（2026-12-12，P0 独立候选）
- 基线 main a24950e6；#137 0524ca9 原生单宿主五项 CI 已通过，分支历史仍较主线落后；#138 c67f2d5 核心 480/480、Foundation/Chromium 交付记录验收通过，Business 待核。本窗口 product/plugin-lifecycle-overview-p0 仅重构统一目录，复用当前 /api/plugin-catalog、/api/plugins、启用快照、原安装/服务操作及 ProductShell。合并协调须保留 #137 与 #138 的 plugin-center 变更，禁止直接覆盖共享文件。
- 候选统一展示已登记/已发现、安装版本、注册包可用版本/更新回滚、依赖与导航、真实健康观测、WebDeck DB 检查缺失或运行证明，按来源/状态/名称筛选，详情抽屉跳转原操作入口。管理操作仍由原 Supervisor、token 和二次确认约束。未新增自动初始化、安装器或升级执行器；数据库初始化与其他插件环境专项仍待 #137 迁移完成后逐项补齐。
- 新增纯逻辑及 Chromium 断言，待真实 CI、浏览器截图与 Mac 本机验收。P0：统一三窗口集成后复验全量；P1/P2 暂停。
## 最新用户决策：标准插件实际重构（2026-12-12，优先于历史方案）
2026-12-12 用户再次明确：本次要求实际重构既有 WebDeck 为 LifeOS 标准插件，清理与标准插件交付无关的代码、配置、依赖、构建及部署入口。取消独立产品/独立网页客户端作为交付目标、独立 MV3/newtab 与 Tauri；未来浏览器扩展由 LifeOS 整体承担。优先审查并复用现有插件契约、导航、宿主认证/授权、资源及生命周期；保留 WebDeck 业务 UI、收藏/分组/拖拽/搜索/壁纸、导入导出及已有数据。独立 HTTP/TLS 网关、登录、服务进程和专属打包须逐项核对依赖，能由宿主安全接管的部分完成迁移后删除；若宿主尚缺必要能力，仅补最小固定安全接口，禁止绕过授权或提前删除仍被引用的实现。保留 PG 数据、备份及迁移/回滚，默认禁止清除用户数据。先审查实际代码与在途 PR，独立重构分支，完成标准安装启停升级卸载、实际浏览器及其他插件回归后再合并。


## 最新产品形态决策（2026-12-12）
2026-12-12 用户明确调整：WebDeck 是 LifeOS 标准业务插件，统一由插件中心管理安装、启停、升级与卸载。取消独立 WebDeck 浏览器扩展/MV3/新标签页替换、独立扩展权限与打包任务。未来 LifeOS 整体浏览器扩展形态仅作为待用户批准的候选，由宿主统一提供权限、生命周期与入口；WebDeck 通过标准插件接口接入。实际重构并移除独立产品相关架构；保留业务数据、功能与安全边界。
相关 Issue #122 已调整。

## WebDeck P0 可信目录与服务生命周期（候选，2026-12-12）
- P0：#129 5801e41 的 Foundation 474/474、Business 48849029605 实际注册回滚/重新升级及 HTTPS 三插件回归通过，合并 main 0ee82f4。新候选增加可信固定目录（仅 WebDeck 可直接安装，其余三个明确操作者生成），由 LifeOS 启动器显式 opt-in 管理固定 WebDeck HTTPS 子进程；仅 IPC 所属子进程，随机凭证回环控制面、固定命令、禁止任意 PID/URL/路径、子进程最小环境且不传 admin URL，真实数据库角色/schema 读取健康、启动/停止/异常及重启状态；保持独立运行和既有认证。注册启用与服务状态分开；停用入口不自动停止独立服务。新增核心和既有真实 PG17/HTTPS Chromium 生命周期回归候选，尚未执行确认；本机真实部署、完整内容升级和自动化依赖安装仍待。

## WebDeck P0 注册包回滚候选（2026-12-12）
- P0：基于 #128 479bf77 独立堆叠，#127 33f1cc0 实际 HTTPS job150205510817 完成 PG17 check、initialize-empty、重复拒绝、原登录及 Chromium。核对 main a95d667 的 0.1.0 与 0.1.1 注册包 HTML Git blob 均为 e2210d541653ac49a60c86c5c997ca65c18bd77f，清单仅版本变化。候选新增固定 0.1.1→0.1.0 注册元数据回滚，双锁、token、方向专属摘要、graph、相同载荷、无依赖/业务目录和原子收据，保留启用状态；增加 UI 与真实 Chromium 断言。仅注册包，不回滚独立服务代码、数据库 schema 或业务数据。新 CI 未执行确认，保持 Draft；#127/#128 优先验收合并，之后 retarget 本 PR；通用内容升级、环境检查和服务生命周期仍待完成。

## WebDeck P0 联合验收（2026-12-12）
- #127 3e7e04c 五项 CI 通过，旧 HTTPS workflow 未运行新增初始化 CLI；33f1cc0 复用真实 PG17 空库 fixture 走 check / initialize-empty / 重复拒绝、原认证与浏览器，实际新 CI 待验。
- #128 1933d80 Foundation core/OCI 通过，application 150204383266 旧空态文案超时（#127 已修），live 外部 probe 失败；Business 查询中。双亲整合 #127 与 #128，保留原升级/导航测试，最新联合 CI 待验，禁止提前合并。
- 当前 Linux 容器无 Mac 工作区、无 PostgreSQL/Docker，GitHub DNS 失败；仅 GitHub API 可用。未修改用户数据库或启动生产服务。P0：核验 #127 初始化真实日志与全部 CI，先合并 #127；核验 #128 联合 CI 与截图再合并；本机按专用 PG17、可信双 HTTPS origin 及独立角色部署并登录验收。P1/P2 停止。

## 首页专项（2026-12-11，PR #120 方案变更）
- 用户确认首页独立生活仪表盘：时间与日历、天气、今日计划、重要倒计时、时间进度、便签、快捷收藏。隐藏插件业务摘要及重复管理入口，侧栏和正式业务页保留。个人记录保存在当前浏览器 localStorage（有界、验证、保存失败明确；暂不跨设备同步）；天气由用户主动选城市后通过固定 Open-Meteo 服务查询，不使用定位，默认未选择，失败明确。七项排除保持。无新增依赖，拖拽/布局编辑/同步暂缓。
- 基于上一版 049f4b1，替换首页业务摘要，更新测试与文档；最新 CI/真实天气/浏览器截图均未确认。P0：核验 CI、实际交互及四视口视觉，必要修复后合并；P1/P2 暂停。其他窗口成果保持。
- 旧 049f4b1 Foundation 48749035460、Business 48749035446 通过，仅属已替换方案；b6393ce 查询时无 workflow。main e039a6e 已整合家谱；双亲候选保留 #119 真实侧栏几何断言，补目标/收藏重载与独立无拦截 Open-Meteo 真实浏览器验收，天气失败阻止合并。新 CI/截图未确认；本机运行环境不可达。

更新：2026-12-11，产品化 P0 家谱正式入口候选；#116 已合并，基线 main c24fe4b。

## 当前专项（最新状态）
- #119 a6f924e Foundation 成功，Business 失败在新增侧栏拦截器注销竞态；修复测试生命周期，保留几何断言，13 人截图尚未产生。
- 用户反馈 #118 8b0f896 Foundation 48745773988 / Business 48745774083（重试）成功，451/451，41 张实际截图复核，合并 465c88d；#119 2fdb35b Foundation 48746185661 / Business 48746185718 成功，451/451，41 张截图复核。#119 基于 #118 合并树补强正式 UI 测试（13 人四辈四区、配偶、深浅、地区、真实待决 API 导航几何），仅虚构档案，最新联合 CI 待验。
- 用户本机截图确认 #117 页面已启动，反馈侧栏切换跳动、管理菜单缺失、应用名称/图标和三态主题。Core 候选：根 Provider 保持最近确认的导航快照及主题/折叠状态，目标页面仍独立验证启用门禁；明确读取失败清空，统一 URL 导航，三态 radio，删除底部小字。新 CI 待验，P0 用户反馈限定范围。
- #117 bf3dfb3 Foundation 48740541359 成功（449/449、typecheck/build、application Chromium、OCI、live source）。Business 48740541397 job149831434191 在旧共享 smoke:93 键盘焦点断言失败，reload 后只等主题按钮，状态 select 尚可能 disabled。仅补真实状态加载完成及初始焦点断言，保留单次 Tab 必须到搜索框的要求；家谱专项尚未执行。部分截图 27 张 artifact 16499415503，不能标联合验收通过。新 CI 待确认。
- #115 文档合并 3ef1a8b；#116 ecc7e5e 三项 PR CI 48738662906/48738662893/48738662887 成功，449/449 core、61/61 family；合并 c24fe4b。C 正式客户端已交付；本候选仅 Core 注册默认辈分谱/静态报告 Tab，复用原生命周期门禁与 C browser 脚本，补真实管理 UI 二次确认清除和四视口 fixture 截图。新 CI 与实际联合验收尚待；无新增依赖、权限或存储。
- #107/#112 已合并；#113 01fb33e 三 workflow 成功并合并 bcbfb4f，444/444、实际 AI 原生历史与网络 Chromium、36 张 fixture 截图；外部 AI live probe HTTP403 保留。
- #114 f9a4e19 三 workflow 成功并合并 4c46594，家谱固定宿主与私有数据生命周期已交付。C 适配既有 UI，Core 单一挂载，待联合浏览器；禁止重复存储或放开 sandbox。
- P0 剩余：家谱动态入口、全站联合验收、用户本机网络/代理/双主机、PG17 Worker 与真实 08:00 入箱。P1 待 P0；P2 暂停。详见 PRODUCT_ACCEPTANCE 最新证据；未标 V。

## 历史专项记录（保留原始证据）
- #96 已合并 c5ccb8a；#106 合并 f9ce4ad（429/429，三工作流）；#105 合并 e936325（425/425，三工作流）；#104 合并 cc9bb7d（423/423，持久 fixture Chromium 来源/日期/搜索、移动端、停用门禁）。精确 CI 见各 PR。当前 main cc9bb7d。
- Core #107 原 0e1b337 类型失败；本候选修复 TaskSummary narrowing，吸收 #102 深浅/系统主题与中性深灰 token，接入已合并原生收件箱 Tab，保留 #107 统一侧栏和报告健康解耦；基于当前 main 双亲集成。新 head 待 CI。#102 待核对功能覆盖后关闭重复 PR，保留分支。
- #103 最新 84a0556 核心/资源/工作区成功，家谱专项 60/60 后 prototype-smoke.mjs:41 失败；C 正在处理。#108 最新 7a3efaa 尚无 CI；#109 历史读取候选待 retarget main 和验收。真实网络 transport、家谱可信编辑、真实日报及最终截图仍待。
- #96 原 head a3e5d74 的 Foundation 48730937821、Business workspace 48730937781 实际成功；专项脚本尚未覆盖新增任务视图。此轮补桌面/移动报告与任务切换、安装状态读取失败及跨标签停用/重启回归，任务视图隐藏全局报告刷新（避免主动卸载任务组件）。保留现有静态服务健康门禁及服务器授权。新 head 待 CI；未访问用户本机。
- 用户指定 Monica 新版深色截图作为视觉基准，见 UI_GUIDELINES；Core #97、A #98、B #99、C #100、D #101 已实际创建。业务窗口可独立开发，Core 管理共享入口与根锁，禁止重复 PR。
- 见 [逐项验收基线](PRODUCT_ACCEPTANCE.md)；固定 main 1d0e79faf55211cf26513bcc279a5a73a690d2f0，审查正式三业务入口均为静态 iframe、现有 AI 任务/调度组件可直接复用。首轮候选接入 AI 正式页面的报告/任务切换；未执行构建、浏览器或本机验收。
- Core 负责统一 Shell/组件；A 负责情报、日报历史及收件箱；B 真实诊断；C 正式动态编辑；D 仅必要授权/Worker 阻塞。并行独立分支，共享锁 Core 协调。#84/#60 保留暂停。
- P0 下一步：本 PR CI 及实际业务页操作验证；Core 统一布局，A/B/C 分别推进清单 P0，D 本机 Worker 与必要授权。P1 完成通知、监测、移动端和部署；P2 暂停。无本机权限时标记待验收，不宣称通过。

## 本机部署进度（2026-12-11）
- 本地 `8775e5b` 与远程 main `1d0e79f` 合并，保留 3002 端口修复；生产 Webpack 构建、类型检查、423/423 测试通过。第一次沙箱测试和 Turbopack 构建因本机监听权限失败，已在主机权限下重验。
- 原 `.lifeos` 备份在本机临时目录，原示例插件保留。三个业务插件已安装启用并真实浏览器打开；家谱为仓库虚构示例，网络报告为本机私有数据；AI 初次采集 6/6。不得提交运行数据。
- 专用 PG 17.12 本机 socket、peer 映射、独立队列及最小角色已建，Worker 冻结锁通过、官方 npm audit 0、check 为 checked、运行状态为 daily-local-inbox；专用数据库初始备份已生成并验证目录。Shell 3002、静态源 3001，Worker/Shell 由当前用户 launchctl 运行，PG 由 pg_ctl 运行。均未配置登录后自动启动或自动重启；关机、注销或崩溃后需先核查进程和锁，再按部署指南恢复，不能盲删锁。
- 08:00–08:59 首次真实定时 claim、归档/收件箱及页面一致性尚未发生、未验收；撤销测试未在正式授权执行，避免停止用户需要的日报。网络休眠或进程停止会错过且不补跑。不得标记 P0 完成。
- 在途 PR：#84、#60 保持 Draft，未更改。合并后本机代码未推送；实际用户数据不提交。

### 下一轮 TodoList
- [ ] 登录后按指南检查 PG、Shell、Worker 状态、授权及锁；确定安全可靠的运行方式，遵守不自动重启约束。
- [ ] 下一次北京时间 08:00–08:59 保持机器唤醒、联网和服务运行，核对同日 claim、唯一收据、报告/归档/收件箱与页面；记录失败及 403，不虚报成功。
- [ ] 用独立隔离数据验证撤销及停止语义，不撤销正式运行授权。
- [ ] 验证完成后停止开发；不扩大 P1/P2 范围。

## 快速恢复
读 AGENTS、ROADMAP、PRODUCT、OSS_REUSE_AUDIT、本文件及相关 workstreams。独立分支/worktree、固定 SHA、实际 job/代码/依赖验收；禁止强推、覆盖并行成果或提前开放权限。P0/P1/P2 保留。

## 当前状态（集成收尾）
- I-30：#92 合并后 Foundation 48721196843 四 job 成功，419/419。#94 Foundation 48721314261 确定性 core/application/OCI 成功；独立 live probe job149768132971 返回 HTTP 403（保留证据），workflow 成功，合并 c956993。#93 a3a43d3 五 workflow 48721221836/48721221605/48721221864/48721221737/48721221793 成功，core149767832569 421/421，application149767832496 实际 Chromium 授权/撤销/同源/API拒绝/读取失败恢复通过；转 ready 并合并 de2f520。合并后四 workflow 48721658533/48721658524/48721658599/48721658618 查询时运行。固定 08:00 scope、授权与进程分离、无外部通知；实际用户本机部署未执行。#84 保留独立证据、#60 暂停。
- I-29：#92 已通过 Foundation 48720866506 四 job 并合并 5bf4d3d。#90 合并后家谱 48720679168 成功，#91 主线 5439beb Foundation 48720746317 四 job 成功（core 149766312146：419/419、0 fail）；此前取消的 Foundation 保留历史记录。#92 合并后 Foundation 48721196843 查询时仍运行。D #93 a3a43d3 Draft 为可视化调度授权和状态设置，独立验收，未合并；实际用户专用 PG/peer、私有 store、授权与 Worker 启动及 08:00 收件箱仍待用户环境。#84 保留独立证据，#60 暂停；无权限或运行代码改动。
- I-28 收尾：#90 固定0c604dd 五工作流通过，Foundation48719013830 core149760532154 419/419，真实本机socket Worker48719013924 job149760532863 通过身份、重复进程、SIGTERM、重启、撤销、移除定义；真实PG17完整日报48719013878 job149760532420 通过归档/入箱/CAS及cron、每日claim。两个专项冻结24包安装及npm audit 0 vulnerabilities。#90 merge800222a，#86随之合并；#88 86f2522 原始提交为祖先（behind=0），已评论7610981467关闭重复PR，分支保留；#91 merge5439beb。#90 合并后主线两个专项48720679132/48720679113成功，Foundation48720679048已取消，家谱48720679168查询时运行；最新main回归仍待确认。#84独立证据保留，#60暂停。实际用户环境、peer认证、08:00真实运行仍待操作者部署验收，外部通知关闭。

## 已合并主线（原检查点）
- main dfa8e44af7490881af5fc9e7ec7938bd41a412dc。#85 758feb2，Foundation48635219991 四job成功，合并9e14eac。
- #87 c8b0b8e，Foundation48716934588 四job、413/413，真实CLI48716934579、三业务48716934572 成功，合并d011220。复用A collectDailyObservations/publishDailyObservations，旧CLI兼容。
- #89 初版 b149f6d 真实PG17/冻结依赖专项48717452005 job149755371300（audit 0、完整日报/归档/入箱/CAS成功）及全部五workflow通过。发现#86/#88并行实现后移除重复Worker/Compose/lock，不覆盖D。最新0bf0ff8 仅9个独立文件，直接调用#87；Foundation48717968912 确定性三job成功、416/416，旧独立AI probe失败单列；PG17 48717968985 job149757087963 实际完整日报/归档/入箱/CAS成功，真实CLI48717968932、家谱48717968945、三业务48717968946成功。合并dfa8e44。旧refresh grant不扩权；--confirm-daily-report-and-inbox 独立scope、08:00–08:59 UTC+8每日claim、单次采集、原task receipt。授权锁与catalog锁保护日报写入，随后原页面CAS；跨文件非原子，部分失败留证据/未确认，零自动重试。固定 .kernel-daily 私有档案，外部通知未启用。
- #86 a283bca、#88 86f2522 独立D Worker及冻结锁。原job149753493644/149754693147 日志实际socket身份核查、重复启动、SIGTERM、重启、撤销及移除定时定义通过，audit 0；CI失败原因为临时sticky socket文件清理权限。
- #90 0c604dd（Draft），基于 main dfa8e44 与 #88 双父保留原提交；仅两固定fixture socket路径清理、统一两个专项冻结lock、启动grantId绑定、未知stop留锁；实际子进程日报scope及注册竞态测试。查询时 PR CI 48719013878/48719013924/48719013830/48719013876/48719013873 进行中，未合并。#86/#88 原分支保留，#84独立实验保留，#60暂停。
- 七项排除保持，dev.54开发检查点。

## 历史阶段 P0 — 正式调度交付（保留证据）
- [x] #90 固定SHA真实socket子进程与真实PG完整日报、Foundation五工作流通过并合并；原D及lock提交保留。
- [x] #90 合并后家谱与 #91 主线 Foundation 最终回归已确认；419/419。
- [x] #92 主线回归及 #94 文档合并；#93 五工作流/421项/Chromium验收并合并。
- [ ] #93 合并后精确 main 四工作流最终核查。
- [ ] 用户本机专用 PostgreSQL17/peer身份与真实store、冻结依赖安装、显式scope批准及启动；验证实际08:00执行与收件箱。需操作者环境；不得推断已部署。

## 历史阶段 P1
- [ ] 实际运行反馈及可靠外部通知（单独授权），网络真实探测、家谱动态入口与自托管。用户限定本轮仅自动日报。

## 历史阶段 P2
- [ ] UI/SDK、无收益基础设施、旧SQL与额外地区。

## 历史阶段继续/暂停判断（当前以专项为准）
只继续合并后回归、实际部署及必要修复。依赖和部署入口已锁定，当前操作者按 [部署指南](workstreams/kernel-worker-deployment.md) 执行；无用户环境访问时暂停代码扩展。主线已有完整日报处理器，用户本机未访问。正式服务默认关闭、须显式部署，禁止公网暴露或共享数据库。禁止盲删遗留锁、重复投递或提交私有数据。卸载默认保留数据，删除二次确认。

## Core #97 堆叠候选
见 [产品 UI 交接](workstreams/core-product-ui.md)。先完成 #96，再验收 #97；未执行用户本机部署或截图验收。各业务窗口保持独立，P0 真实产品验收优先。

Core #97 第六轮候选：基于 70c0411，保留并行修复及 AI 收件箱；管理真实统计/筛选与公共组件，扩展四视口截图 artifact。详见 workstreams/core-product-ui.md。待 CI/视觉证据，不重复实现 #102。

Core #97 第七轮：c7cf8b1 两 workflow 成功，实取 36 张截图，发现移动健康信息竖排、重复安装引导与管理表格可发现性问题，修复候选已写。见 workstreams/core-product-ui.md；新 CI/截图复验后合并，A/B/C 依赖各自已验收入口。


## 家谱产品功能补齐（#121）
- #121 已同步 main `cd8dca5`，合并提交 `2e1ec7b` 保留原 PR head 为第二父提交，未覆盖首页/天气等并行成果。
- 已实现双向称谓计算器、成员详情抽屉、快捷父母/配偶/子女/兄弟姐妹、共同父母显式确认、弹窗式编辑和预检确认。新建档案默认人物“小明”，只作用于新初始化。
- 最新主线 CI/Chromium 待验；下一步 P0：祖辈/孙辈/姻亲向导、成员资料/关系编辑删除闭环。P1：家族名称、字辈、备注；3D 必须先审查上游许可、依赖和卸载生命周期。


## 家谱资料能力候选
- `product/family-metadata-and-notes` 新增家谱名称、根人物绝对辈分字辈、成员备注。字段为可选项，旧版档案可直接解析，沿用现有加密备份和预检/CAS。
- 浏览器测试覆盖名称、字辈、备注、搜索及加密恢复。下一步评估原版 Three.js/g3d 本地化 3D 关系图；保留原版与 Three.js MIT 许可声明。

- 家谱 3D 候选：直接移植原版 g3d.js 核心与固定本地 Three.js r128，使用真实路径、释放资源及2D回退；#124 元数据依赖先合并，3D 实际 CI/截图未验，用户真实档案不访问。

- #124 567e20f 已合并：独立 Business 两次取消，采用 #125 2c92655 四项成功的联合后续树及完整元数据断言验收，保留取消证据。#125 57 张实际截图复核发现动画初帧、移动裁切，补稳定帧/宽高自适应及深浅截图，最新 CI 待验。


## WebDeck #122 专项续接
## WebDeck #122 专项续接（与最新 main 合并）
## WebDeck #122 W1 PG17 通过 / HTTPS 候选
- 73e1984 四项真实 CI 全成功：Foundation48768130654（459/459、application/OCI/live成功）、W0 48768130649、Business48768130667（三业务联合及天气HTTP200、artifact16512469949）、W1 48768130643/job149925020315。PG17 实际重启映射32768→32769，受限连接重建成功，持久化与独立库 pg_dump/pg_restore 均通过；driver lock artifact16512234809。
- W1 第二切片候选：独立 services/webdeck Node HTTPS 服务（继续复用同一 TS/PG 业务，不调整 LifeOS 绑定或 Worker）；核查 Better Auth 稳定 v1.7.30（MIT）官方源码/package exports，固定 pg@8.16.3。独立 auth schema、auth/runtime 分角色、显式操作者迁移及创建账户、公开注册关闭、HTTPS secure cookie、服务端会话、固定 Host/Origin、大小上限、认证 GET/POST + ETag/If-Match、CAS/幂等及状态码。实际隔离 TLS+PG CI 验收候选含双会话、跨用户、错误密码、会话撤销、CSRF、权限及拒绝注册。依赖传递锁由实际 CI 产出后冻结；尚未通过新 CI、未部署，未开放公网。单进程 rate limit；未来部署需审核备份包含 auth/schema、私有证书/配置、密码恢复及 operator orphan 账户处理。W2 UI 等认证HTTP通过后接入，禁止临时无认证入口。
- P0：核验实际认证 HTTPS CI，必要修复和冻结依赖，随后 W2 收藏桌面；P1/P2 暂停。
## WebDeck #122 W0 已验收 / W1 候选
- W0 6453ce8 已通过：Foundation 48766994729（455/455、类型/构建/application/OCI 成功；独立 AI probe HTTP403 保留），W0 48766994706/job149921131863 六组真实 Chromium pointer/keyboard、390px无横溢出、零外联；artifact16513677948（23文件、12截图）。gzip 76050/78160/78388 B，1000收藏/100当前渲染首屏中位42.4/55.8/42.1ms、JS heap 18.0/28.0/14.8MiB；Homarr 200/1000项 p95 2.253/6.927ms。仅实验切片，5次首屏、单次JS heap非RSS，Mac多标签、完整产品预算待验。选定 dnd-kit@6.3.1/sortable@10.0.0/utilities@3.2.2 + CSS Grid，Homarr c2a11834 三纯算法文件为 W2 局部复用范围（移植保留 Apache-2.0、上游来源和许可；未 vendor），Mue 仅参考。
- W1 第一切片已提交：纯TS有界 workspace 模型，独立 webdeck DB/schema 固定迁移，规范化 board/folder/bookmark/receipt，owner RLS、固定 runtime role、参数化批量快照、CAS行锁、幂等收据、事务回滚及未知提交重试语义；复用既有 DatabaseSession 与 pg@8.16.3 候选，未加入生产依赖锁。新增真实PG17 CI 双连接、权限负例、回滚、重启及独立库备份恢复。尚未取得新CI，未创建用户数据库、开放API、实现认证、布局/资产/增量接口或生产生命周期。当前内部 owner 必须来自未来可信认证适配器；RLS依赖可信服务设置主体，禁止暴露任意SQL。首切片全量有界CAS替换，后续W2按需增量；当前 receipt 无自动清除，保留幂等历史，后续明确配额/保留策略。W1 必须继续验收实际PG、冻结驱动、身份与安全API，禁止提前开放网络。
- 下一轮 P0：核验 W1 实际 CI、必要修复，随后接成熟认证与双客户端HTTP；W2 UI待W1门禁，P1/P2暂停。
## WebDeck #122 W0 源码审查/实测候选（2026-12-11）
- W0 ebc9706 实际验收失败：Foundation 48763268532/application149908385744 TS2307/TS7006，根 tsconfig 纳入隔离实验尚未下载的 upstream；W0 48763268360/job149908384483 键盘落点公告等待超时（run.mjs:9:883），无完整 browser 结果。两次三种 bundle gzip 均 76050/78160/78388 B，原始 Homarr 算法再次通过，200/1000 项 p95 1.887/5.159ms。修复：根 tsconfig 仅排除隔离实验目录，专用 CI 仍执行上游算法与 bundle；pointer 与 keyboard 分开以干净 document 实际执行，等待激活和两帧再按方向/提交，断言最终顺序并记录实际公告、失败截图。保留真实 CI 门槛；W1 尚未启动。
- W0 第一轮 39b54b8：实际 workflow 48762890978/job149907080953，8 个固定上游文件哈希、依赖安装成功；artifact16511402226 已下载复核，npm audit 0 漏洞，锁元数据 MIT/Apache-2.0/0BSD（react-icons 子图标仍需来源许可确认）。esbuild 三个 bundle gzip direct 76050 B、Mue 78160 B、Homarr 78388 B；原始 Homarr 算法跨容器/取消/循环/resize 通过，20次基准 200项 p95 2.215ms，1000项 p95 6.058ms。真实浏览器首组 pointer 已过，键盘复位等待超时（run.mjs:9:611），整体 CI 失败、无浏览器结果/截图。仅修复拖拽结束动画/焦点/键盘激活及落点公告的实际等待，保留排序断言；移动窄屏补可读 CSS。新 head 仍待实际验收。锁证据仅实验，未写生产依赖、W1 未启动。
- 基线 main 5f1ac5b，保留最新家谱/网络改动，双亲同步 #123。W0 源码边界已核查：Homarr v2.16.0 精确 c2a11834 的 packages/boards/src/grid/{engine,placement,types}.ts 仅相互引用，具备跨容器、碰撞、resize、事务取消；完整 section-grid / icon-picker 耦合 Mantine、Homarr context/API/auth/translation，不搬整套。Mue 精确 678e1d7 SortableList/SortableItem/DragHandle 使用 dnd-kit + react-icons；QuickLinks 依赖 localStorage/EventBus、默认 icon.horse 外联，禁止直接复用此存储/图标行为。暂定 CSS Grid+dnd-kit，Homarr 纯算法可选、Mue 交互参考；最终以 W0 真实 CI 为准。
- 新增独立 GitHub Actions W0 实验：固定上游文件/hash/license、隔离依赖安装及审计、实际三切片生产 bundle、真实 Chromium pointer/keyboard、200/1000 数据与尺寸/首屏采样，上传证据。当前本地 GitHub/npm DNS 不通，CI 未确认，W0 未完成。P0 下一轮核验真实 workflow/必要修复，确定复用后 W1 PG17；P1/P2 停止。
W1 f44405c 实际 PG17 job149924364552：迁移、两客户端、嵌套收藏、CAS/幂等、RLS/权限负例、输入拒绝与真实回滚全部通过；pg_dump 已执行，docker restart 后旧随机映射端口 32768 返回 ECONNREFUSED，备份恢复未执行。仅修复 CI 连接就绪：每次重启/恢复重新读取 Docker 映射端口，并用真实受限 pg 客户端 SELECT 1 进行有界探测，保留原持久化/恢复断言。新 CI 待验。驱动锁 artifact16512039864。
W1 HTTPS 4c746ef CI48770740734/job149933910447：Better Auth 1.7.30 + pg 8.16.3 实际安装35包、npm audit 0、auth schema 迁移成功；操作者创建账户失败（原错误仅脱敏通用消息，HTTPS登录尚未执行）。定位候选为 fs/promises.readFile(0) 不支持数字文件描述符；改为有界 stdin 流读取，记录固定阶段而不泄露凭据/邮件/SQL。保留全部认证负例。同步 main567e20f 的家谱成果，PR已可合并；新CI待验。锁产物16515756972，待冻结。W2 尚未启动。
4958b67 实际 CI：W0 48770964833、PG17 48770964816、Foundation48770964828、Business48770964815 成功；HTTPS48770964832/job149934681194 认证迁移及两账户初始化成功，两个同账号登录成功，第三次成功登录前因同IP已有一次错误密码请求触发429。实际读取 Better Auth v1.7.30 rate-limiter/index.ts：sign-in 特殊规则3次/10秒。测试保留生产规则，明确断言429与Retry-After并等待真实窗口后登录第二账号；不放宽生产限流。新CI待验，W2暂未开始。
W1 23ccb4e 五工作流真实成功：HTTPS48779034880/job149962300342，PG48779034913，W0 48779034898，Foundation48779034889，Business48779034906。真实 TLS/Better Auth 登录、secure cookie、3次/10秒限流与恢复、双会话共享、跨用户隔离、ETag/CAS/幂等、CSRF、注销撤销和禁注册全部通过；npm audit 0。原始认证 lock artifact16516716053 经字节核对，Git blob aa3dbb3c6d78516c584fc9421c42c066f5e13c6e（17742字节，35包）。提交锁并切换 npm ci；冻结版仍需复验。同步 main acfcc83 的家谱3D成果。W2 下一步收藏桌面，正式跨设备物理机/认证数据库备份和生产部署待验。

W2 第一批：从固定 Homarr v2.16.0 c2a11834 核对三个纯 TS 文件 SHA 与原 LICENSE，正式引入，保留来源说明；无整站依赖。新增桌面/文件夹/收藏的可共享业务操作、同容器真实 Homarr 布局排序适配、空容器安全删除及测试。待最新 CI；独立 React UI/真实浏览器接入下一切片，尚无用户入口。

W2 独立桌面第一切片候选：React19/TypeScript、dnd-kit 固定直接版本与已 vendor Homarr 核心，隔离静态构建（Next主栈不改）、同源 HTTPS 登录及持久化 API。桌面/文件夹/收藏增改删、空容器保护、文件夹内移动、拖拽排序、搜索、同步与冲突重试、右栏/移动深浅、字母图标、开源许可入口。新增固定静态资源 allowlist/CSP，真实 CI 候选包括生产构建150KiB门槛、PG HTTPS 两 Chromium context、鼠标拖拽、编辑移动、搜索、同步/重载/注销、截图及外联检查。最新CI尚未确认，UI lock待冻结；壁纸/自定义图标、导入导出、跨容器拖拽/尺寸、LifeOS嵌入、真实设备和Mac性能待后续。无生产服务或数据修改。

W2 b4714fc Foundation core job149968865847 462通过/1失败，真实 ERR_MODULE_NOT_FOUND 来自 Homarr 原始 engine.ts 无后缀 ./placement；仅将 engine.ts/types.ts 内相对导入明确为 .ts（保留 Apache许可与修改记录，算法不变）。独立 UI 专用 CI 类型/构建已通过，完整 Chromium 待验。

3554e6b 五项 CI 全成功，Foundation464/464，HTTPS48781158774/job149969642667 真实浏览器与登录、同步、拖拽、移动、刷新、注销、零外联通过；bundle gzip82837B，auth/ui audit 0。实际 artifact16521481530 下载，UI lock 21101B/42依赖条目（含平台可选）原始 blob fc1bb29dea3caa1ec927e456049898396ba7af80 精确一致，现入库，UI CI 改 npm ci，冻结版待复验。

W2 产品化数据候选：增量 migration0002 仅新增 board.wallpaper/bookmark.icon；旧记录无图片字段保持兼容、同一用户版本CAS持久化及备份。为首版限制数据成本，图标48KiB/128px、壁纸500KiB/1920×1080、全快照2MiB，静态PNG/JPEG data URL，仅格式/头部尺寸与PNG静态结构检查（不是完整解码器），客户端上传将 canvas 重编码，不接受SVG/URL抓取。JSON v1完整导出及受限 Netscape HTML 书签转换（保留两层文件夹、无HTML DOM、拒绝超限、跳过危险URL），导入全部新增桌面和重新分配ID，预览后才保存，无覆盖；HTML仅收藏层级，图片走JSON。最新CI待验，用户数据库尚未迁移。

W2 UI 产品化候选：基于用户参考的紧凑 CSS Grid、图标化网站入口、3×3 文件夹预览、右侧窄栏、按桌面自定义壁纸及半透明面板，移动端密度；上传 PNG/JPEG/WebP 后 canvas 重编码且同一PG工作区保存。编辑模式提供 JSON/HTML 导入预览（数量、跳过危险URL、追加新桌面）、导出及图片移除。新增真实 Chromium 双会话图片持久化、九图文件夹、HTML导入/JSON与HTML下载、截图、零外联验收候选。首版仍仅支持同容器拖拽、两层文件夹、总2MiB；无真实favicon自动获取/尺寸自由布局，独立模式尚未挂载LifeOS。最新CI待验，无本机或生产数据改动。

31bff9e 实际验收：Foundation 467/467、W0/PG/HTTPS均成功，HTTPS48783054664/job149976207007 真浏览器图片跨会话持久化、文件夹9图、HTML导入预览、实际JSON/HTML下载、重载注销、0外联；gzip86658B（84.6KiB），audit0，artifact16520918350。复核两锁字节与入库一致、实际三张桌面/移动截图。发现搜索按钮文字换行、文件夹面板小、测试数据过少；本轮仅UI必要修正：合并为单搜索框+收藏/网页切换，搜索按钮不换行，文件夹双列宽/3×3预览，底部许可，66收藏/6组/12根图标的高密度实际截图fixture，1280/1440及320/390；新CI尚待。壁纸为虚构渐变测试，用户壁纸不上传；实际参考中的自由尺寸、跨容器拖拽、内置小组件及正式嵌入仍待，图片总2MiB限制保留。

f93ef29 实际验收：3554e6b 五项 CI 已通过；最新 Foundation48783657942 467/467、W0 48783658184、PG48783657970、HTTPS48783658015/job149978283958、Business48783657947 全成功。认证和UI npm ci/audit0；artifact16522337282 实际下载8截图及2锁，UI fc1bb29dea3caa1ec927e456049898396ba7af80、auth aa3dbb3c6d78516c584fc9421c42c066f5e13c6e 精确相符。高密度66收藏/6文件夹/12独立入口、84.7KiB gzip、图标壁纸双会话、HTML导入预览/JSON HTML下载、真实浏览器通过。实际复核1440与390截图发现九宫格仅整体打开目录，与用户截图直接访问差距；本轮小修：浏览模式mini图标直接打开对应收藏/子目录，标题进入完整文件夹，编辑模式保持排序；按hostname稳定彩色本地fallback、保留上传图标。新增真实点击popup并拦截明确用户触发的fixture导航、9图断言及返回目录测试；其余自动请求仍0。无新依赖/数据库迁移。最新提交CI待验；W2仍待跨容器拖拽、自由尺寸、真实导入样本/图标配置与W3宿主正式挂载。

45bd772 HTTPS48784675549/job日志真实通过，artifact16523240150实际下载复核1440/390壁纸桌面，gzip87009B（85.0KiB），冻结两锁 audit0；图标直接popup已验。W2 本轮实现编辑模式文件夹/上一级明确投放区、跨容器移动（同桌面，保留原ID和尺寸，模型原子拒绝循环/深度）、卡片独立宽1–4高1–3格，指针拖动右下角/方向键调整，CSS Grid响应式逻辑跨度，移动端宽最多2格；仍采用自动排布，非任意xy自由定位。增量0003列、旧记录默认尺寸、JSON兼容、真实PG重启恢复断言及双会话真实浏览器拖入/移出/尺寸测试候选。新增依赖0；本机尚未迁移。正式宿主入口下一切片，保留HTTPS/安全门禁。新CI待验。

W2/W3 宿主入口第一切片：新增独立无数据的 webdeck.bookmarks 0.1.0 注册包，复用原安装启停卸载，左侧品牌下概览上显示有效启用入口，服务端 GET /api/webdeck/entry 复核本机与安装状态，固定操作者 LIFEOS_WEBDECK_ORIGIN HTTPS origin，正式页面可打开真实独立服务；未配置明确提示。无公网开放、无代理、无任意 iframe，保留 HTTPS/Secure/SameSite 与 XFO/CSP；当前 HTTP LifeOS + 独立 HTTPS 的完整内嵌仍未实现（后续验证安全同站HTTPS或受信宿主适配）。入口卸载不触碰独立PG，独立客户端可继续运行。新增真实宿主安装/启停/顶部入口/链接/禁止跨来源/卸载测试候选；此宿主测试只检查独立服务链接，不冒充实际跨服务嵌入。最新CI待验。

b11bbc0 五项 CI 实际成功：Foundation48786194416 470/470、W0 48786194364、PG48786194459、HTTPS48786194415、Business48786194404/job149987077456，实际安装启停入口/卸载成功，artifact16522916946 下载并复核正式入口截图。当前切片新增可选同站 HTTPS、不同 hostname 的 WebDeck /embed（精确 CSP frame-ancestors，Fetch Metadata same-site iframe；默认独立页 XFO DENY；保留 secure/Lax、原 Host/Origin/CSRF 与 PG 权限）。LifeOS 服务端配置 LIFEOS_WEBDECK_PARENT_ORIGIN + LIFEOS_WEBDECK_ORIGIN，WebDeck WEBDECK_EMBED_PARENT_ORIGIN，新增独立 loopback-only TLS shell gateway（固定 Host、同源请求、固定 loopback upstream、清除 forwarded/cookie，不改原HTTP API授权）；同一React独立页面、右侧 iframe、独立打开。两主机名须属于同一 schemeful site、DNS/hosts 指向本机、真实证书可信；HTTP继续独立打开。新增实际鼠标尺寸1列1行+第二context持久化、实际Next/PG/Chromium HTTPS嵌入登录/CRUD、host-only cookie、同站恶意frame CSP阻断、停用卸载边界等专项候选；新 CI 尚未通过。无新依赖、无数据库迁移。物理设备、真实用户配置和自由xy仍待验。

嵌入候选浏览器验收统一使用真实 Chromium 请求（浏览器 host-resolver 映射仅 fixture；Node Playwright APIRequestContext 不继承该 DNS）。独立页拒绝 iframe/header、直接 /embed 拒绝及恶意 sibling 对宿主 API 的真实跨源请求均通过浏览器发起，保留安全断言，最新 CI 待验。

79bd00d 最终五项CI实际成功，Foundation471/471、HTTPS48788167219/job149993849864 完整安全内嵌与真实鼠标 resize、artifact16524601945已复核；Business48788167179 attempt2/job149996386057 原插件及天气HTTP200，首次503系瞬时失败，未改验收。合并前发现原静态报告 frame-ancestors 仅HTTP shell，HTTPS宿主必然被拒；仅添加显式配置且验证过的精确HTTPS父origin（保持原HTTP、独立静态origin、sandbox、script/connect/form限制）。新增三插件真实HTTPS Chromium回归：静态报告、AI历史/收件箱/任务、网络预览取消、虚构家谱创建编辑与3D、启停、恶意同站来源拒绝及截图。实际新CI待验；不开发新业务、不加依赖/迁移。正式本机证书/DNS/数据库部署待执行，停止新增功能。


## P0 插件交付续接（2026-12-12）
- 基线 main 1a212a0；#123 已合并。独立 product/builtin-webdeck-delivery 候选：固定可信 WebDeck 包一键安装，沿用本机安全门禁、SDK 打包、事务 Supervisor、默认停用及导航；外部包上传保留。实际测试、构建、本机 PG/HTTPS 和浏览器未执行（运行环境 GitHub DNS 不通，无法访问用户本机）；CI 先验，禁止宣称完成。
- P0：核验一键安装候选 CI/浏览器，随后实现安全版本发现/升级事务、授权依赖检查及 WebDeck 专用 PG/TLS 初始化和服务管理，真实本机验收后停止。其他业务包的私有数据及联网授权保持原样。P1/P2 暂停。详见 workstreams/webdeck.md。


## P0 #126 第二轮
- cef6245 Foundation core 473/473、OCI、Web API 通过；application 150157770716 因空状态提示文案断言超时；live probe 150157770611 外部403；Business 48834585929 查询中。同步旧文案断言。
- 候选：固定 WebDeck 0.1.0→0.1.1 注册元数据升级，现有锁/graph preflight/原子收据替换，校验旧 token、源码包摘要、相同载荷/契约、无资源/依赖/业务目录；保留启用及独立数据库。其他内容升级仍禁止。新增实际浏览器回归候选，未验。

- 并行合并：#126 cef6245 已合并 a95d667，旧 CI application 失败证据保留。后续代码走新 PR。PG17 首次初始化 CLI `services/webdeck/initialize.mjs`：显式 check/initialize-empty、专用库 owner/角色检查、固定三个迁移单事务、拒绝已有 schema；原 auth provision/HTTPS 不变。新 PG workflow 修改受工具限制，未取得真实初始化测试，服务管理与本机部署仍待完成。

- 补强候选：托管启动前核对冻结直接依赖版本、UI 构建、TLS 文件可读性、固定专用数据库 URL/角色及 Node 版本；控制面严格字节长度校验、重复停止不延长退出窗口。真实 Chromium 新增未安装启动/跨源/任意字段拒绝、占用端口的独立服务保护。新 CI 待验。

## 2026-12-12 · P0 联合验收续接
- #131 已合并 b8d7578：标准插件是最终交付形态，现有服务仅作安全迁移兼容层。A 7a8784f Foundation 475/475、Family、真实 PG17/HTTPS/Chromium 服务启停重启与数据保留成功；Business 48850837396 job150215495888 达15分钟作业上限取消，日志证明前三业务安装及 AI 收件箱通过，下一网络专项未结束，具体卡点尚未证实。B #132 2986167 核心476/476、Family、HTTPS通过，Business待；C #133 e1ded32 四项工作流均通过，Business job150223434005 实际网络/家谱/WebDeck回滚/HTTPS三插件和天气通过，部署预检和锁竞争修复通过。新主线联合CI仍待。P0：A→B→C 顺序集成，保护数据与认证；暂停新增功能与独立产品扩展。

## 2026-12-13 · 宿主源码放置

依 [目录标准](SOURCE_LAYOUT.md) 按领域整理首页、家谱、情报及外壳。业务数据和运行时不迁移。本地 496/496（新目录检查 5 项）、TypeScript、Next.js 生产构建通过；实际 Chrome 复用合成请求检查首页 1440/390/320、导航键盘和焦点 820/390/320、天气 POST/家谱/情报 1440/390。未触及个人数据或执行外部天气请求。P0：等待本 PR 远端集成验收。P1：待网络和插件 UI 专项完成后，分别移除旧路径转接入口；P2 暂不拆无必要的全局 store。


## 2026-12-13 · 知识精读免费采集引擎 P0 接续

- 当前分支 `feat/knowledge-reading-p0` 已将最新 main `d421f8b` 合入，集成提交 `82b70b5`；相对 main ahead 7 / behind 0，无文件冲突。Foundation CI `49051025310` 的 scope、core、OCI、application 均成功；其中类型检查、生产构建、本地应用 Chromium smoke 与截图归档步骤成功。两项 live probe 按工作流跳过。
- 免费采集路线：仅接入用户有权提供的字幕/媒体文件与官方明确授权的接口。B 站公开开发者文档目录未发现字幕/逐字稿读取 API；现行服务条款限制未经授权的自动化内容提取/下载。因此不实现未公开播放器字幕接口、弹幕接口或 yt-dlp 对 B 站的自动下载。得到大脑继续作为可选来源。
- 本地识别候选：`whisper.cpp v1.9.6`（MIT），固定 CLI 适配，不把模型或二进制打入插件包；官方 CLI 支持 flac/mp3/ogg/wav 输入、SRT/VTT/JSON 输出与进度回调。Mac 与 Docker 的真实性能/模型准确率尚未实测。
- 下一步：P0.1 实现用户导入 SRT/VTT/BCC JSON 的时间戳解析、去重和兼容归档；P0.2 设计受限的本机 Whisper 执行入口（固定可执行文件、固定参数、无 shell、私有临时文件、用户确认、取消/超时/清理）；P0.3 用 1440×900 浅色 Chromium 及 Mac 本机合法样本验收。只有 P0.2 安全边界和实机测试通过后才接入一键转写。Docker 适配后续复用同一接口。
- 当前执行环境无用户 Mac 工作区访问权限，GitHub DNS 解析不可用；远端状态通过 GitHub 连接器核验。未执行 Mac Whisper 性能测试、未下载 B 站内容、未读取账号凭据、未调用 GPT、未创建 PR 或合并到 main。

## 2026-12-13 · 知识精读 P0.1 实施与首轮回归修复

- feat/knowledge-reading-p0 已完成 SRT/WebVTT/BCC JSON 解析、时间戳统一格式、字幕独立档案、资料库 UI、按 BV+分P 去重，以及解析/档案/桌面 Chromium 测试。提交 30ca70f；随后根据实际失败调整浏览器烟测，提交 fb6e391。
- 实际 CI 49052469064：core/scope/OCI success，application 在 Local application smoke test 失败。已读取真实 job 日志，根因是既有得到大脑导入失败用例仍断言旧提示 /请核对来源/，而 API 新错误文案没有该短语；与字幕导入功能本身无关。当前修复将 API 错误提示改为统一、具体且保留该短语；同时在读取文件前检查 File.size <= 8 MiB，避免先将超大文件读入内存，并增加 8 MiB 上限单测。
- 本轮新增的浏览器字幕流程此前未执行到（旧断言先超时）；修复后须重新以真实 CI Chromium 完成：字幕文件选择、时间戳预览、确认保存、页面刷新后持久化验证。CI 通过前不把 P0.1 标记完成。
- 当前仍未完成 P0.2 whisper.cpp 固定宿主执行器、真实 Mac 合法媒体识别/耗时/内存测试。禁止 B 站未公开接口抓取、远端视频自动下载、读取 Cookie、调用 GPT 或提前合并。无 PR；保留独立分支。
### P0.1 第二轮 CI 结果

- 提交 b167ac8 的 Foundation CI 49052956699：core/scope/OCI success；application 的字幕文件上传、解析、保存已执行成功，随后在页面标题断言失败。真实日志显示 `getByText('本地字幕示例')` 同时匹配资料列表按钮和详情 h2，Playwright strict mode 报歧义。修复为精确 heading role 选择器，确保下一轮继续验证刷新后的档案持久化。
### P0.1 第三轮 Chromium 定位修复

- CI 49053294910：core/scope/OCI success；字幕上传、解析、确认保存、详情标题断言成功。后续正文定位超时，真实原因是 `.text` 为 CSS Modules 源类名，构建后已哈希，测试使用原始类名无法匹配。给正文容器增加 `data-testid=reading-transcript`，测试改用稳定测试标识。下一轮继续验证正文显示及刷新后持久化。
### P0.1 第四轮 Chromium 断言修复

- CI 49053538955：core/scope/OCI success；字幕导入、保存、详情标题及正文容器均实际通过。随后测试在 Node assert.match 处失败，原因是传入了字符串而 API 要求 RegExp；改为 assert.ok(text.includes(...))，保留实际中文正文内容断言和 reload 后第二段正文断言。
## 2026-12-13 · P0.2 本地 Whisper 执行器首版

- 已新增 src/supervisor/knowledge-reading-transcriber.ts：仅从本机环境读取 ffmpeg、whisper-cli 和模型绝对路径；检查真实文件、owner、权限、硬链接和模型大小；固定 FFmpeg 参数并限制 file 协议、单音轨、16 kHz 单声道 PCM WAV、3 小时输入上限；whisper-cli 固定 -l auto -t 4 -osrt -of ... -pp，不使用 shell、不继承完整环境变量、不自动下载模型、不联网调用 AI。
- 支持本地用户选择的 MP4/MOV/MKV/WebM/AVI 与常见音频文件；上传/API/任务状态及 UI 尚未接入。执行器要求 LIFEOS_FFMPEG_BIN、LIFEOS_WHISPER_CLI、LIFEOS_WHISPER_MODEL，CI 使用 Node 子进程替身验证参数、进度、输出限制、超时与取消。
- archive.ts 已增加 sourceKind=whisper 与引擎版本/模型元数据的持久化类型。首次 CI 49054247667 定位到版本号校验正则转义错误及执行器的 TypeScript 环境类型/路径导入问题；本提交修正三项。
## 2026-12-13 · P0.2 本机转写任务闭环与远端验收

- 当前分支 feat/knowledge-reading-p0，集成基线 main d421f8b，最新已核验提交 34866f5。没有创建 PR、没有合并 main。该分支包含 main 合入、P0.1 字幕文件导入和 P0.2 本地 Whisper 执行器、任务 API 与 UI。
- P0.1：SRT/WebVTT/BCC JSON 本地解析，时间戳统一、8 MiB 文件上限、50,000 段/24 小时/1.8M 字符限制；私有档案、BV+分P 去重；资料库可阅读字幕与 Biji/Whisper 来源。真实 Chromium 验证上传、预览、确认保存和 reload 持久化。
- P0.2：本机 FFmpeg 将用户选中的媒体转成 16 kHz mono PCM16 WAV；whisper-cli 输出 SRT 与真实进度。固定绝对二进制/模型路径，owner/权限/硬链接校验，shell=false，环境变量最小化，FFmpeg file 协议白名单，512 MiB 文件上限、最长前三小时、4 线程、进程输出上限、20 分钟音轨提取超时、6 小时转写超时及取消。
- 任务系统：本地持久化收据、单任务锁、进度、取消、失败状态、重启后 unconfirmed 恢复。恢复操作要求用户先在活动监视器确认 ffmpeg/whisper-cli 已退出；恢复后清理临时媒体并保留收据。archive 新增 sourceKind=whisper、引擎版本/模型/段数。API 仅允许同源 loopback。
- 真实 CI 49056913849：core、scope、OCI、application 全部成功。真实桌面 Chromium 验证原有 Biji 桥接、字幕上传/解析/保存/reload、本机 WAV 上传、缺少本机工具配置时生成失败收据，以及页面刷新后读取任务状态。1440×900 浅色截图已下载检查。
- CI 的本机 Whisper 路径故意未执行：GitHub runner 未安装用户模型与本机 FFmpeg/whisper-cli；缺少配置时的失败与恢复路径已验证。没有真实 ASR 准确率、Mac 耗时、内存、温度、取消中的实际子进程及真实媒体成功转写证据。
- Mac L3 尚未完成。下一步：在用户 Mac 安装 ffmpeg/whisper.cpp，下载模型并设置 LIFEOS_FFMPEG_BIN、LIFEOS_WHISPER_CLI、LIFEOS_WHISPER_MODEL；运行真实合法媒体样本，验收进度、SRT、取消、重启恢复、临时文件清理、CPU/内存/温度与准确率。无用户 Mac 终端访问权限，不能代替执行。通过后再创建独立 Draft PR。禁止 B 站远端自动下载、未公开接口抓取、Cookie 读取、GPT 加工和提前合并。

## 2026-12-13 · 资料库初始化并发修复

- 文档提交后的 CI 49057245440 暴露：知识精读首次加载时，资料库 GET 与任务状态 GET 之外的插件管理请求也会竞争同一 fail-fast catalog lock；一次 409 会使初始 shelf 读取失败，添加按钮持续禁用。现为知识精读 GET 读取增加有界 409 重试，并确保任务状态 hydration 的 finally 始终完成。POST 保存请求不自动重试，保留冲突保护。
- Homebrew 当前 whisper.cpp formula 使用 `brew install whisper.cpp`；README 已更正旧名称。
## 2026-12-13 · V2 P0a 安全修复候选
- 基线 #170 `1adfc68`，main `d421f8b`；五条自动 CI 均成功（Foundation PR 49105909008、Push 49105903625、Business 49105909021、Docs 49105909005、Family 49105909062）。#171 `1a0e610` 仍基于 `c02f5dc`，存在冲突，迁移路径仍含退役入口。#170 单次业务修复，#171 负责搬迁对齐，不双写、不合并。
- 取消静默截断：FFmpeg 在固定私有输入/输出及原时限下按重采样样本时钟解码至 10801 秒（1 秒溢出哨兵），验证实际 RIFF chunk、文件长度、PCM 格式及 data 字节；超过 10800 秒立即失败，明确提示先分段，禁止调用 Whisper 或保存部分结果。严格解码错误退出。当前上限针对第一条实际解码音轨；分片账本、原媒体 PTS 映射、多音轨选择另期。无新依赖或档案 schema 变更。
- 资料库、最近任务、指定任务 GET 对确切外层 catalog lock 冲突映射 409；其他错误保留原状态，既有有界 GET 重试、POST 不重放、锁不抢占。补充真实隔离目录锁浏览器测试与稀疏 WAV 边界/损坏回归。恢复文案明确为清理后重新提交。
- Linux FFmpeg 独立合成 FLAC 命令实测哨兵产生大于 10800 秒 PCM；仅验证命令行为，完整新提交测试/真实 Chromium 与 Mac L3 待执行。没有云调用、下载、模型安装、历史数据迁移或合并。旧档案模块未改；保留历史测试断言。
- 下一步仅核验新 CI（实际变更触发），#171 迁移对齐退役入口、数据保护、锁修复和时长拒绝，联合树 L3；真实 Mac 仍待。Groq 等云端一律不接入。

## 2026-12-13 · 联合树 P0a 截图复核
- #171 由其他窗口集成至 #170，联合 head 64acc72，main 未合并。Foundation PR 49110044767 实测 547/547，真实 Chromium 保留 3h 边界、锁竞争、旧档只读及状态灯；原 49108274359 Business 与联合树四项必要 CI 成功。非阻塞 Delivery live probe 403 保留记录。artifact 16674592454 实际下载，复核三张知识精读截图。
- 实际截图发现填充按钮 hover 文字同底色（全局 .btn:hover 优先级），失败任务 phase complete 显示已完成。仅插件局部 CSS 与终态展示修复，新增真实浏览器颜色及失败语义断言、截图滚动到错误提示。未变更任务/数据/云端接口。新 head 必要 CI 待验证。
- 独立运行产物、物理卸载由原架构窗口负责；Mac L3 仍待本机权限。保持 Draft，不合并、不接云端、不重复 CI。

## 2026-12-13 · V2 P0b.1–P0b.2 候选
- 用户批准结果保护与收据容量治理，基线 #170 `3f460fe`（五条自动 CI 成功；Foundation 49110703747 547/547，真实 Chromium），main `d421f8b`。#171 已集成至本分支；开放 PR 仅 #170，恢复 Draft，禁止提前合并。现有代码目录为 plugins/knowledge-reading，独立运行产物另由架构专项处理。
- 保持 notes-v1.json、24 MiB、原有 BV/P 去重、旧档读取及原子替换。ASR 成功后在私有 work/<id>/pending-save.json 先落盘有界结果、身份与 SHA-256，再归档；失败时保留待保存收据及对应锁，已持久化后尝试清除原媒体/临时音轨。仅显式 retrySave POST 复用现有锁和档案函数，禁止重新启动引擎；同键不同内容保留冲突。重启对账须验证相同正文/元数据；仅已提交才清理。若结果落盘或锁失败，则保留原 SRT 等残留文件供人工检查，禁止盲目恢复删除。安装版本变更须人工检查，旧 checkpoint 不自动迁移。
- 最近任务收据 100 条仍有界；在锁释放、无活动/未保存记录的前提下，将最旧无残留工作目录的终态收据按原字节迁入私有 history/，按 ID 可读取，不自动删除。遇不确定状态或历史路径冲突 fail closed。历史收据持续增长，后续根据实际容量做归档管理。
- 新增测试候选：真实 24 MiB 边界（隔离合成旧档）、保存失败结果与旧档保护、同键冲突、重启对账、损坏 checkpoint、实际子进程替身计数证明仅重试保存、100 条收据迁档与残留目录保护、Chromium 保存按钮/请求断言。没有安装模型、调用云服务或访问真实用户数据；本轮本地 GitHub DNS 不通，完整新提交测试与真实 Chromium 待自动 CI，不能视为通过。
- 当前限制：待保存期间保留单任务锁，先解决归档空间/存储错误再保存；没有新增删除档案或自动扩大 24 MiB 的功能。新 checkpoint 成功后保留至归档完成，磁盘完全不可写时仅可保留已经存在的原始结果供人工处理。未实施分片账本、断点续传、Mac 实机或云端。

## 2026-12-13 · V2 P0b 首轮实际 CI
- #170 51c70d1 Foundation 49121739442：core job 151104391517 实际 549/550；新增 100 条收据迁档（427）、24 MiB 保存失败/重启/仅保存（428）、精确对账/冲突（429）全部通过。application job 151104448916 实际 typecheck/build/Chromium 成功，日志确认仅保存请求及旧档保护。真实 Mac 仍待验。
- 唯一 core 失败为原取消竞争用例第88行：测试主动获取外层锁时返回 store locked，尚未进入取消断言。仅对测试夹具获取锁做有限等待（最多500ms，精确锁冲突且回调尚未进入才重试），finally 确保取消并等待 job 后才清理隔离目录。原取消成功、进程停止、持锁90ms、工作目录移除、后续任务可启动断言保留；生产代码及锁不变。新 head 自动 CI 待验，禁止重跑旧树、云服务、合并。
