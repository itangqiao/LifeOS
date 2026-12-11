# 窗口 D · 插件引擎交接

## D-12a：P0 Worker 最终验收；P1 可视化日报调度授权
- #86/#88 的 sticky socket 清理失败已由集成 #90 修复并保留原提交、冻结依赖；#90 0c604dd 合并 800222a，实际 PG17 子进程 48719013924 job149760532863 通过 identity、duplicate、SIGTERM、restart、revoke、schedule removal（daily scope）；Foundation 48719013830 core419/419、application/OCI/live probe 均通过，真实 PG 48719013878、三业务48719013876、Family48719013873 成功。合并后 Worker 48720679132、pg-boss 48720679113、Family48720679168 成功；Foundation 48720679048 取消，最新 main 5439beb 的 48720746317 查询时执行中。#89 完整日报及站内入箱已合并，不另造业务执行器。
- 新增同源本机 /api/kernel-schedule GET/POST，严格2KiB/字段/固定每日完整日报 scope；preview+显式授权/撤销，authority 同一短锁中比较预览时 priorGrantId 防止跨授予/撤销的陈旧确认。旧 refresh grant 不扩权，需先撤销再确认；时区/cron 固定，不能提交命令、路径、数据库或外部渠道。状态投影仅显示安装状态、审批/范围、最近 claim、关联收据、advisory worker lock（不宣称 liveness）；未授权默认关闭。读取失败暂停 UI 操作；授权不启动 Worker，仍显式本机 CLI 部署。保留现有任务中心，不修改共享依赖或 #84。
- 2项确定性权限/状态测试及真实 Chromium 授权二次确认、撤销、跨源/任意操作拒绝、读取故障恢复验收。新 CI 未确认；本机真实部署仍需操作者，外部通知未授权。P0 新CI/必要修复及集成合并；P1 实际用户部署和反馈（不新增额外界面）；P2 暂缓。

## D-11d：P0 #83 完成；P1 本机 Worker 正式启动/部署入口
- #83 2dd7c4d 已合并，main 8fb6e17；PG-boss 48634454525 job149466912364 授权 worker、单日 claim、撤销/移除通过；Foundation core 408/408、OCI/application 成功，旧独立 live probe 失败（外部来源可用性），真实任务 48634454481、三业务48634454465、Family48634454754 成功；合并后 main 48634937213/216/264 成功。#84 独立复用验收不修改其文件。
- 新增明确本机 worker check/run/reconcile，严格私有配置、专用固定 lifeos_queue DB/role、Unix socket、实际 DB oid/cluster/当前主体与受限角色核验、拒绝 PG 环境覆盖，使用已安装的 pg-boss 12.41.0 / 受审 lockfile，不自动安装。前台运行、独立进程锁、SIGTERM 停止、撤销观察后移除 schedule，复用现有授权/收据，不自动重启/授予权限；故障保守退出。可信宿主/socket/DB 管理员仍是边界。
- 独立 worker package.json（无共享 pnpm lock 改动），CI 解析 lock、npm ci、npm audit high gate、上传 lock artifact；新 PG17 network none + Unix socket 真实进程 check/错误身份/重复启动/优雅退出/重启/撤销与定时定义移除。两项核心 config/identity tests；部署文档含 peer auth、批准、运维及限制。最新 CI 待核实；传递依赖 lock 正式采纳和许可证审核仍需集成协调，CI socket fixture 不等于实际生产 peer 验收。未访问用户本机、未启动真实用户定时任务；P1 日报归档/通知待 A 复用，P2 暂缓。


## D-11c：P0 候选验收完成；P1 每日调度持久授权与实际 worker 适配
- #83 92098db：pg-boss 48633499238 job149463454726 实际 PostgreSQL17、cron、队列重启、排队取消、失效/replay 拒绝全部通过；Foundation48633499010 四job成功、405/405，application149463452420 typecheck/build/Chromium成功。main 1e10cbd，#82 开源复用原则已入主线。继续独立 #83，不变根 lockfile。
- 持久本机明确审批：schedule-preview/approve/revoke/status CLI，绑定 static installation:state revision 和独立 grantId；私有 approval.json，严格字段/文件权限/短锁，只有显式审批可启用，撤销不依赖队列可用。每天北京时间08:00–08:59只允许一个持久 claim（失败/崩溃同样消耗，不自动补跑），跨撤销/重批保留当天 claim。拒绝旧 grant、旧安装及窗口外投递。用户选择08:00为现有日报方向的默认值，未启用实际用户日程。
- 复用既有 task ID/收据/取消与 CAS，publication gate 在实际提交期间持有审批锁：撤销成功后不得发布，提交进行中撤销 busy，网络请求可能自然结束；未确认不盲重试。pg-boss queue adapter create/schedule/work/reconcile，固定 cron/timezone/queue、retry=0；撤销后残存 cron 即使投递也被拒绝，显式 reconcile 移除。无通用任务/任意 SQL/HTTP。
- 三项核心测试及真实 pg-boss worker fixture：审批、单日重复、revocation during collect、失效 revision、实际 worker 注册、成功/重复/撤销投递、reconcile。最新 CI 待核实。仍需集成窗口协调正式固定依赖/传递许可及安全审查、专用本机 queue DB/连接配置、显式 worker 启动部署与运维手册；当前实现授权与可绑定实际 worker 接口，未部署长期生产 worker 或完整 A 日报归档/投递。真实用户环境未访问。
- P0：新提交验收；P1：集成审核依赖锁及本机 worker 实际部署、A 日报归档与通知复用；P2 暂缓。禁止为定时任务再自研队列。

## D-11a/b：P1 pg-boss 隔离验证与任务管理安全易用性
- #78 02f4af4 已合并 main 42a436f；主线 Foundation 48632425616 四 job 成功、Family 48632425819 查询时运行。按 #82 OSS_REUSE_AUDIT.md 候选路线，独立 D 分支。上游 pg-boss 12.41.0（MIT，Node>=22.12/PG>=13），固定候选版本，仅 CI 隔离 npm install，产生实际传递依赖 lockfile artifact；尚无生产依赖/锁文件或完整传递许可与安全审查。参考 https://pgboss.io/api/scheduling 、https://pgboss.io/api/workers 。
- kernel-scheduled-task.ts 薄适配：固定队列/每日北京时间08:00候选 cron，绑定真实 static installation:state revision，启动前后核验，复用现有刷新计划、CAS、取消/收据。队列 delivery UUID 与权威 task receipt 共用，锁内拒绝已记录 ID；不把队列状态当业务成功，取消/未确认不自动重试。未开放持久生产调度授权、worker、Web queue 或实际自动日报；这是固定 AI 刷新候选而非完整每日归档投递。
- 新增两项确定性测试与独立真实 PG17/pg-boss smoke：受限 CI role、每日时区 preview、真实 cron 秒级 fixture、队列实例重开后持久任务、exclusive 排队、实际业务 fixture 执行、重复 delivery/失效 revision 拒绝、排队取消。根 pnpm lock 保持；CI transitive 仅本次解析留档，不声称生产锁定或完整许可/安全验收。跨文件/PG 无原子提交，故禁止自动重试和 exactly-once 承诺。
- 任务中心增加任务名/ID 搜索，读失败保留快照并暂停操作，关闭旧确认；扩展真实 Chromium 故障注入及恢复测试。未增权限。最新 CI 待核实。
- P0：仅验收/必要修复，用户实际本机使用；P1：候选验证后由集成窗口协调固定依赖锁、授权/调度与 A 单次日报复用、数据库驱动和家谱 Broker，P2 暂缓。未访问用户机器或生产DB。

## D-10e：P0 构建修复与 Web 实际执行/取消验收
- 基线 #78 be1635a；Foundation 48626227187 core/OCI/live probe 成功、application TS2339 失败，三业务 48626227227 build 同因失败，真实任务 48626227197 与 Family 48626227300 成功。main 0c41dad；继续独立 D PR，不沿用旧成功冒充本轮验收。
- 显式 TaskSummary 判别联合修复 finishedAt/phase 类型错误，继续脱敏 GET；取消终结分支 await 控制锁内写入再释放外层 task lock，避免提前释放。观察时容忍已释放的短控制锁；其他异常文件继续拒绝。受信 Manifest 以标准 JSON import 固定打包，兼容 Node22 CLI/Next 构建，避免依赖编译后的 import.meta.url 路径。
- 扩展实际 Chromium 操作：通过真实 POST preview/run 完成任务，核对持久收据、全新鲜来源和 HTML；再经页面取消第二次执行，断言精确任务 ID、拒绝取消已完成记录、持久 cancel-requested、最终 cancelled、旧页面字节完全相同。仅 Foundation application 的 CI 启动命令使用 Node preload 测试 fixture（固定官方 URL 响应与临时 gate），无产品测试后门；原真实联网 CLI 专项仍独立。新验收需最新 CI 实际通过，未经验证不得宣称完成。
- 本轮未新增产品功能、业务模块、SDK 或依赖。P0：本轮 core/typecheck/build/Chromium、三业务与集成审查；用户本机拉取重启验收。P1：定时任务/日报、家谱统一 Broker、正式认证/DB 与升级回滚按需求。P2：界面及额外适配器暂缓。首个任务闭环验收通过后停止无必要扩展，交集成窗口合并。

## D-10d：P0 本机业务任务执行与提交前取消
- 基线 #78 dcc078c，Foundation 48625550366 core/OCI 成功、独立旧 live probe 失败、application 运行；真实任务 48625532947/48625550322 均通过；Family/三业务查询时运行，main db08357。沿独立 D PR。
- 复用固定 AI 刷新与 CAS；POST /api/kernel-tasks 仅本机 Host + exact Origin、拒绝跨来源、JSON 2KiB 严格字段、固定 preview/run/cancel 与精确确认、任务 plan token/page SHA。Web 请求等待实际任务结束，状态继续轮询；无通用命令、路径、URL、注入 collector 或任意任务。非生产认证，禁止公网/反向代理暴露。返回仅 id/state 或预览所需 token/SHA，历史 GET 继续脱敏。
- 增加持久 collecting/cancel-requested/publishing 阶段、独立短控制锁；取消仅 collecting 接受，写入 durable cancel-requested，原 CAS 前在同一锁中检查并标记 publishing。取消后禁止该任务发布，既有网络请求可能继续结束；已进入提交拒绝取消，不假称即时停止或回滚。终结结果 cancelled/succeeded/unconfirmed，旧 running phase unknown 不允许取消，恢复保守标记 unconfirmed。遗留控制锁同样人工核查，禁止盲删。CLI cancel <id> --confirm-local-cancel。未新增生产调度、认证或 DB。
- 任务 Tab 增加预览/确认执行/取消确认、已取消状态、提交阶段提示、轮询时防重复提交；两项核心测试覆盖取消前后边界；Chromium 验证固定任务预览、错误计划/参数/来源拒绝，已有真实 fixture 展示。真实 Web 执行/取消端到端尚待后续验收（真实 CLI 网络专项已成功）。
- P0：最新 CI/集成审查、Web 执行/取消实际验收；P1：定时调度/日报、家谱宿主、升级回滚按用户需求；P2：界面增强暂缓。无共享 SDK/依赖/业务模块修改。用户本机拉取/重启验收仍需操作者。

## D-10b/c：P0 中断恢复与 P1 业务任务只读管理
- #78 515663f 基线；Foundation 48624791464 core/OCI/live probe、Family 48624791880 成功；application/三业务 48624791553 查询时运行。main db08357 已合并 A #77；#78 mergeable true。独立 D PR，集成窗口负责合并。
- kernel-intelligence-task.ts 增加只读 status 快照（记录状态非进程 liveness；锁前后观察；仅最近 100 条摘要、无 token/sha/内容）；显式 CLI recover <taskId> --confirm-local-interruption，需操作者确认旧写入者退出并手工处理遗留锁，恢复本身取得同一任务锁，仅唯一 running 记录标记 unconfirmed，禁止推断成功、自动重试、删除锁或改业务页。已终结记录拒绝重复恢复。新增实际 SIGKILL 子进程测试：锁仍阻断、人工确认后恢复、页面保留、显式新计划重新运行。
- /api/kernel-tasks 只读本机 GET，复用 web-policy、no-store；插件中心业务任务 Tab 自动刷新、筛选、完成/未确认/未终结、锁提示。Chrome 测试空状态、真实 fixture 任务结果、筛选、跨来源拒绝、POST 405 及摘要脱敏。未开放 Web 执行、生产认证、定时调度或写接口。
- 新增独立 Kernel live intelligence task CI，临时安装真实业务包、CLI preview/run/list、真实联网 collector、页面 SHA 与收据一致性验收；外部可用性与确定性 CI 分开，历史来源非零不记为全新鲜；最新执行待核实。无共享依赖或业务模块变更。
- P0：最新 CI/安全复审、任务实际联网链路；生产认证与受控执行入口按实际需求推进。P1：定时任务与真实进度/取消、家谱宿主、升级回滚。P2：管理视觉、额外通信适配器暂缓。用户本机实际验收优先。核心任务完成后停止预研性迭代。

## D-10a：P0 首个实际业务任务闭环（AI 情报刷新）
- 基线 #76 aa73a67，Foundation 48624066950 四 job、Family 48624066954 成功，三业务 48624066913 查询时运行；提交期间 #76 已合并；main 0f17f2c，四文件基线一致，新分支 feat/kernel-intelligence-task。选择复用 A 已有 ai.intelligence 原地刷新、完整采集与历史展示，不修改 A 模块或新增采集来源（既有历史兼容来源保留）。独立 D 分支。
- kernel-intelligence-task.ts 与 scripts/kernel-task.ts：可信本机固定任务 ai.intelligence.refresh，preview 返回现有启用状态 token 与页面 SHA，run 需二者及显式确认。复用 refreshIntelligenceResilient、collectFullIntelligence、已保存 membership/history 和 FilesystemSupervisor CAS；禁用/重装/页面变化导致旧计划不能发布。网络 I/O 不持有全局锁，单任务互斥，独立私有 .kernel-tasks 收据记录 running/succeeded/unconfirmed、时间/变化数/历史来源数/页面 SHA；无原始报告、URL、错误或个人数据入任务记录。终结写入失败可能留下 running，保守阻断；不自动删遗留锁、重跑或断言回滚。最多 500 收据；人工恢复/历史管理后续实施。
- CLI: node --experimental-strip-types scripts/kernel-task.ts preview ai.intelligence.refresh | run ai.intelligence.refresh <token> <sha256> --confirm-local-task | list。当前 CLI 前台执行，未新增 Web 执行、第三方插件任意命令、调度 worker、通知或生产 DB。宿主固定 handler，独立于 OCI offline service，不声称容器已开放业务能力。
- 三项确定性测试，真实临时安装目录及业务刷新函数（可控采集 fixture），验证新页面、持久收据、无原始数据、并发拒绝、停用 CAS 阻断及遗留锁。实际联网采集由既有 Foundation live probe 独立验证；本轮真实联网任务端到端及新 CI 尚未验证。
- P0：最新 CI/复审、真实联网任务端到端、任务状态/中断恢复与受控入口、生产认证/DB 按实际需要推进。P1：任务中心/定时调度、家谱 Broker、动态页面及升级回滚。P2：多种通信适配器、视觉/自动重启优化暂缓。用户本机验收优先，P0 继续按钮。无 SDK、共享依赖、业务模块修改；集成窗口负责全局文档与合并。

## D-09d：P0 真实常驻服务受控通信与作用域准入
- 基线 #76 28d9f91；Foundation 48623088956 四 job、三业务 48623088880 成功，Family 48623088868 查询时执行。main 472571c，集成 I-23 要求实际任务闭环。独立 D 分支。
- 首个固定宿主通信适配器 resident-service-probe.ts：仅精确 digest 的 docker.io/library/memcached 镜像，使用容器内 BusyBox nc 的 loopback 11211，固定只读 version/quit 协议，非 root、双重时限、输入输出上限及严格响应。无开放端口、挂载、通用 exec/URL/SQL 或用户输入拼接；此是技术验收服务适配器，不代表业务插件能力。
- probeLocalResidentService 仅接受 runId/current stateVersion。持有 catalog→approval→receipt 锁，真实完整图、当前 installation/revision/manifest/approval/image/daemon/唯一 pending resident receipt；复用创建时全部隔离检查、容器实际 running 与 StartedAt/RestartCount 前后复核，drain 前后拒绝。只执行固定 probe，作用域到返回结束，不发放 bearer token 或可脱离锁复用的 lease。旧 lock-free stopLocalRun 拒绝 resident，必须 stop-service（receipt 锁）；紧急 drain 仍可阻止新请求，宿主/daemon 管理员仍受信任。
- CLI: node --experimental-strip-types scripts/plugin-runtime-experiment.ts probe-service <runId> <stateVersion> --confirm-local-probe。增加两个核心协议测试；扩展真实 OCI resident fixture，实际读 memcached version、CLI/实例绑定、旧 revision/drain/cleanup 拒绝。最新 CI 待实测。无共享依赖、SDK/HTTP 或生产 DB 变化。
- P0：最新验收；首个实际业务任务（网络诊断/AI 情报）受控 dispatch/身份授权闭环、生产驱动及数据库 resource authority。P1：任务记录、服务页面、家谱宿主、升级/回滚；P2：UI 与自动重启可延后。避免继续扩大无实际业务收益的 probe 类型；后续优先一个真实业务闭环。

## D-09c：P0 常驻离线服务与进程监管
- 基线 #71 314f17e；Foundation 48621954661 四 job、PG 48621938051、三业务 48621954788 全通过。提交期间 #71 已合并，main 7e3c5d0；九个目标文件与旧基线逐项核对一致，独立新分支 feat/kernel-resident-service，集成窗口统一合并。
- 新增本机 `plugin-managed.ts start-service <id> <stateVersion> --confirm-local-start`，只允许已批准、启用、无 drain 的 offline-service-v1；复用原 OCI create/inspect 策略，显式 restart=no，脱离 CLI 的 Docker 托管进程；启动前持久 resident pending receipt，启动后核验绑定容器真实 running，再释放外层/managed/approval/receipt 锁。未决收据阻断重复运行、停用/父级停用、审批撤销（本机 localApprovals 配置 runtime 根）、卸载；不阻塞无关模块正常写入。旧限时 run 保留。
- `plugin-runtime-experiment.ts stop-service <runId> --confirm-local-stop` 在 receipt 锁内核对 daemon/容器身份、实际停止和移除，肯定移除证据后清理收据；缺失或失败保留 uncertain；已 cleaned 幂等。服务清理追加实例/版本/image ID 验证。无自动重启或周期性巡检、网络、DB、UI、应用健康/授权 lease，service-status 仍只是 advisory（drain 时显示不可用，即便进程尚运行）。
- 新增三项核心测试及真实 OCI 子进程启动后退出、容器继续运行、无关写入、重复启动/停用/撤销阻断、drain 与 CLI stop/cleanup/uninstall fixture。最新 CI 待实测。无共享 SDK/依赖/HTTP 变更。实际生产应统一配置四根，禁止混用旧版；宿主故障需显式恢复。
- P0：本轮 CI/复审，受控通信与真实运行授权、生产连接与认证。P1：动态业务页面、调度/停止、家谱 Broker、升级回滚。P2：UI 增强可暂缓。继续按钮仅在仍有 P0 必须任务时提供。

## D-09a/b：P0 最小隔离服务运行与真实容器状态证据
- #71 2d255ec 基线；Foundation 48621008023 四 job、PostgreSQL 48621008008、Family 48621008006 成功，三业务 48621007990 查询时运行。main c891293 已合并家谱本机编辑 #68，#72 独立工作台锁修复、#73 文档在途。本轮沿 D 独立 Draft。
- 新增 offline-service-v1（仅 managed service，独立或静态父级叶节点），复用现有审批、注册、catalog lock、drain、uninstall、OCI daemon baseline 和受限执行；必须精确 profile 审批，保留 offline-tool-v1 兼容。固定镜像 digest、无网络/挂载/端口/UI/能力/业务资源；本机显式 run，最长 60 秒，停止/退出与原收据清理一致。无自动重启或长期常驻。
- 服务运行收据增加严格 ServiceRunBinding（installationId/stateVersion、Manifest SHA256、实际 image ID），容器 label 绑定实例/版本；观察前后复核真实 managed registration、approval、drain、receipt、daemon、container ID/name/image/labels/运行状态。CLI service-status <runId> 只读实际容器 liveness，advisory，不发出授权 token，不等同服务健康或 DB readiness。旧 offline profile 保持数据库拒绝边界。
- 三项确定性测试：profile/能力拒绝、真实注册/审批/instance 参数、收据持久校验；既有真实 OCI active smoke 增加 managed-service 场景（实际 memcached、运行观察、drain 阻断、stop/cleanup/卸载）。最新 CI 待实测。无 SDK/依赖/HTTP/其他窗口业务变更。
- P0：最新 CI、集成复审；正式服务持久运行与受控通信/权威 lease、真实认证及 DB driver/授权绑定。P1：动态业务端口与任务调度/停止、家谱宿主、升级回滚。P2：视觉与开发体验。当前首个 bounded service 已实现，仍须实际 CI，禁止将 liveness 观察当生产授权。建议继续 P0。

## D-08e / D-07g：P0 真实注册表准入边界与数据库审查扩展
- #71 072d077 基线，Foundation 48620355947 core/OCI/live probe 成功、application 尚执行；真实 PostgreSQL 48620355978 成功；Family/三业务尚执行。main c3d73ff。沿用独立 Draft；集成窗口统一合并。
- kernel-offline-resource-authority.ts 将现有静态和 managed 真实注册表接入 PersistentResourceAuthority 同一 catalog lock，核对完整图、真实 installationId/revision，严格现有 managed receipt/profile parser。离线 tool 即使启用或获批也没有 DB service/liveness 证明，runtimeReady=false、admission=blocked、保守 drain 门；禁止授予任何 database access。无新运行 profile/公开入口。真实隔离 registry 测试覆盖批准/安装/启停、旧实例、遗留锁、伪造 DB manifest、撤销/卸载。此为真实注册表拒绝边界，正向服务授权仍待独立 runtime profile/lease，禁止用虚构 readiness 代替。
- database-namespace.ts 追加 columnAcl/defaultAcl/relationBehavior/foreignRelationAcl 四项检查，拒绝列级授权、异常默认权限、RLS/非内置触发器/规则/继承/分区/生成列、跨资源表/序列/列权限（含未获 schema USAGE 的潜伏授权）。所有既有 audit 调用自动使用 16 项检查，扩展真实 PG 漂移与 Broker 读前拒绝测试，修复权限后核对数据保留。系统 schema/内置例程、管理员信任和非合作 DDL 仍是生产基线约束；不宣称完整数据库安全。
- 无共享依赖、生产驱动或 SDK/HTTP 改动；最新 CI 待核实。P0：真实 service profile/权威运行 lease、受信驱动/认证、grant 到真实主体与 DB binding、完整审查及本轮验收；P1：家谱宿主、动态页面、调度/停止、升级回滚；P2：界面增强可延后。下一轮优先最小受控动态服务运行契约与真实 liveness 验收，避免继续堆叠仅拒绝的接口。

## D-08c/d：P0 持久资源授权及跨进程事务协调
- 基线 main c3d73ff；#56 cac9c1c 已合并 2b9c7e4，Foundation 48618429893 四 job/369 核心、PostgreSQL 48618429964、Family 48618430016、三业务 48618429971 全成功。新独立分支 feat/kernel-resource-grants，集成窗口统一合并。
- kernel-resource-grants.ts：内核私有 .resource-grants 目录，每个批准 UUID 单记录、原子 rename、严格字段/文件/目录及 owner/mode 校验；保留 revoked 历史、最多 1000 条，重复批准须撤销，错误/遗留工件 fail closed。显式确认资源 identity、当前 revision、实例、操作及有效期；重启读取权威 grant。未提供 HTTP/CLI 审批入口。
- PersistentResourceAuthority 持有现有 catalog 外层锁直至 callback/PG COMMIT 返回；approve/revoke、合作式普通生命周期写入均共享锁，busy 即拒绝；待处理卸载 journal 继续阻断。宿主 evidence provider 必须在锁域读取真实状态，不得重入锁，当前仅内部注入契约；现有 offline profile 不支持 DB，不新增生产动态注册或认证。锁外紧急 drain 允许已经准入的写入结束，停用终结仍受锁约束。
- catalog-write-lock 清理异常仅输出通用诊断，保留成功/原始错误结果，遗留锁继续阻断。新增 3 项确定性测试：持久记录/restart/授权拒绝、共锁/损坏路径、清理异常。真实 PG fixture 在实际 UPDATE 后/COMMIT 前由独立子进程尝试 revoke 与生命周期锁，均拒绝；提交后撤销成功且重读拒绝，数据保留。fixture 仍用虚构宿主 evidence，不代表真实安装/运行 authority；新 CI 待核实。
- P0：本轮 CI/集成复审；实际安装/运行证据 provider、完整权限与生产连接、真正授权/停用端到端。P1：家谱宿主适配（协调 #60/#68）、动态服务/前端、任务调度/停止、升级回滚。P2：管理界面/历史及开发体验。无用户数据库、SDK/应用依赖/其他业务文件变化；建议继续 P0，P2 可暂缓。

## D-07f / D-08b：P0 事务结果保护与真实 PostgreSQL CAS
- 基线 #56 6ce3fa0，Foundation 48610560606 四 job、PostgreSQL 48610560608、Family 48610560593 全成功；main a9e9d84。集成 I-19/评论 7595682417 提出 close 异常覆盖结果，按 P0 优先修复，持久 grant 顺延。后续每轮 TodoList 按 P0 安全/交付阻塞、P1 主要功能、P2 可延期增强，明确是否值得继续。
- database-transaction.ts：区分已确认提交、原始失败与 DatabaseCommitUncertainError；rollback/close/诊断 sink 异常不覆盖原结果，清理事件只含 stage/outcome，不记录原始驱动错误；连接关闭失败需运维检查，不自动重试。新增确定性三结果回归；真实 PG fixture 注入已提交后的 close failure、丢失 COMMIT 确认并重新读取证据。
- database-archive.ts 内部固定 lifeos_archive_v1 单档案 bytea（1..128KiB），仅管理员访问；CREATE-only 显式初始化、严格 owner/marker/ACL/基本列类型/无触发器与 RLS；使用已规划的专属 namespace、受信连接、资源锁、Broker read/CAS grant，原子版本匹配与更新，提交未知返回 outcome-unknown。版本绑定安装 instance + 新 UUID；重装保留字节，旧实例/令牌不能写。模块 canonical 内容校验留给可信业务适配器；与 C #60 的 family_archive_v1 提案暂时并存，后续协调固定宿主端口，禁止直接认领或迁移旧表。
- 真实 PG 专项扩展跨连接竞争（一次更新，其他 conflict/busy）、授权/停用拒绝、旧 instance/版本、保留字节、插件角色直接访问拒绝、重复初始化拒绝、真实提交后的模拟传输/清理异常。authority 是隔离 fixture 的受信注入；未证明持久 grant 或真实撤销/停用与提交的跨进程竞态，不接生产数据、HTTP、Drizzle 或动态 profile。最新 CI 待核实。
- P0：#56 最新 CI/集成审查，权威持久授权及生命周期排他、真实撤销/CAS 竞态。P1：真实驱动与家谱适配、动态入口、升级回滚、任务调度。P2：管理界面增强、分页/历史优化。独立文档与分支，集成窗口统一合并；无 SDK、共享依赖或其他窗口文件修改。

## D-07e / D-08a：本机数据库配置与迁移授权、Kernel Broker 资源准入契约
- 基线 #56 4cac175，Foundation 48609632097 四 job 和 PostgreSQL 48609631759 全成功，main 196c22a。#35 已合并。保持 D 独立 Draft，集成窗口负责合并；未访问真实用户 DB。
- database-config.ts：第一阶段仅可信操作者私有配置文件、Unix socket/peer authentication 配置；严格字段、DB OID/cluster identity、绝对规范目录，拒绝额外驱动参数/密码/URL、非私有/非本人/链接文件；绑定只读 endpoint 给受信 connector。此为配置与注入契约，无生产 driver/pool 或真实部署。
- database-migration-approval.ts：Node Ed25519 验签，宿主固定公钥与当前有效批准；签名绑定资源 identity、安装 revision、Manifest hash、DB/admin/OID/cluster、迁移摘要及 mode、approvalId/expiry；仅确认停用且已停止的目标。内核 withCurrent 必须保持权威生命周期及审批排他直到数据库事务结束，接口尚无生产 authority 实现；现有低层迁移函数仍为内部 trusted-only。拒绝错误签名、撤销、过期、变更模式/内容/实例。真实 PostgreSQL fixture 增加正确签名保留重装与拒绝变更/撤销。
- kernel-resource-access.ts：内部 Broker 准入契约，宿主认证主体 + 安装 instance + 当前 revision/manifest + data.own + 独占 database/business resource + read/CAS grant；结合完整父子图资格、实际 runtimeReady、drain、过期/撤销，默认拒绝。withCurrent 明确要求读取/CAS 事务与授权、停用、卸载协调，固定宿主处理器，禁止插件传 SQL/路径/回调。参考 C #46 提案的原子 CAS、资源版本及未知结果语义；本轮只实现授权策略和事务端口，未实现真实持久 grant、CAS 存储、认证或公开路由；旧 runtime profile 不放宽。
- 新增 3 项确定性测试与真实 PostgreSQL 签名迁移补充；CI 待核实。无公共 SDK、共享依赖/lockfile 或业务模块变更。后续优先权威持久 grant、原子 CAS、可信连接驱动及真实撤销/停用竞态，协调 C 的单档案适配；正式 Drizzle 迁移/动态来源仍待接入。

## D-07c/d：受信 PostgreSQL 事务连接与保留迁移原型
- 基线 #35 04d786e；Foundation 48608706365 四 job 均成功（含 live probe），PostgreSQL 48608711735 成功。main f6c61fe。本轮提交期间集成窗口已合并 #35，main 196c22a；六个目标文件经逐项核对无冲突，独立分支 feat/kernel-database-migrations 从新主线提交增量。
- database-transaction.ts 定义可信 kernel 注入的单连接 session 工厂；BEGIN 后限制 search_path/超时，核对 DB name/OID、system_identifier 与 session/current admin，使用资源身份导出的 signed bigint pg_try_advisory_xact_lock；争用 fail-fast、失败 rollback、连接关闭，COMMIT 异常须重新核查结果。仅合作写者；pg_control_system 权限与数据库基线需管理员准备。
- database-migrations.ts 内部受限 additive 原型（create-table/add-column、integer/text/boolean），连续版本、固定 SQL 摘要、事务内归属复核，独立管理员迁移账本拒绝插件访问；initialize 只允许空 schema，resume 必须验证账本与完整历史，拒绝降级、历史篡改及既有对象认领；失败 DDL 与账本原子 rollback。无 purge、任意 SQL、生产入口或真实插件生命周期接入，Drizzle 正式迁移仍待协调。
- 专项 workflow 保留原无网络容器；另建隔离 Runner 上仅 loopback 随机端口 PostgreSQL fixture，临时安装固定 pg@8.16.3（不改应用依赖或 lockfile），验证真实 pinned session、资源竞争、错误 DB OID、保留重装式 resume、增量迁移、重复运行、历史不匹配、DDL rollback、账本权限漂移与原始数据保留。两项核心测试。最新 CI 待核实。
- 下轮：真实生产配置、可信迁移来源与 Drizzle 适配设计、持久授权/生命周期绑定。此轮未读取或操作用户数据库，现有静态与 managed profile 仍拒绝 database；不把测试适配器作为正式连接池。

## D-05e / D-07b：事务物理根绑定与数据库归属复核
- 基线 #35 8131af6；Foundation 48607930444 确定性三 job 成功，外部 probe 失败；PostgreSQL 48607928512 成功。main 46832a7。按集成 I-13 安全审查 7594918887 调整两任务优先级，先修复恢复根漂移，数据库迁移生命周期顺延。
- 卸载日志 schema 2 包含四根绑定 SHA256（配置规范路径、真实路径、设备号、inode、角色顺序）；预览 token 同时绑定根身份；start/恢复及每步前后验证，恢复不得创建缺失 peer 根；拒绝重叠、别名、路径替换、遗留 schema 1 执行（仍可观察）；旧记录需人工核查。内部步骤拒绝无绑定日志。合作 owner-controlled 存储边界，不承诺对抗恶意宿主并发替换或跨设备备份迁移。
- 扩展实际 SIGKILL 测试的错误 managed 根恢复拒绝、三种 peer 根漂移、符号链接、嵌套、inode 替换与遗留日志回归。错误恢复不修改注册记录；正确根恢复后业务文件保留。旧未绑定日志不得自动升级或清理。
- PostgreSQL 内部只读 catalog audit 计划：核实数据库/session/current role、schema owner 与双方 marker、NOLOGIN 最小角色属性、无 memberships、DB/外部 schema 权限、schema/表/序列 ACL、对象归属及无例程。严格布尔证据校验，失败拒绝；真实隔离容器新增 owner/GRANT/角色成员/外部 schema 漂移及修复后原数据回归。只读审查原型，尚未接入生产连接、broker、现存数据重装或迁移。未扩展支持资源类型。
- 本轮无公共 SDK、共享依赖或 DB migration 变更；最新 CI 待核实，保持 Draft，由集成窗口审查合并。下一轮数据库受信连接/事务锁、迁移及保留重装。

## D-06a / D-07a：Web 卸载状态与 PostgreSQL 资源命名空间
- 基线 #35 head c4bc3a0，Foundation CI 48606722480 core/application/OCI 全成功，独立 live probe 失败；main d039911（#21 已合并）。沿用独立 Draft，集成窗口负责合并。
- GET /api/plugin-removal-status 复用现有本机只读策略及 CLI 状态观测；输出检查点/锁/步骤/目标，显式省略 planHash、原始日志、根路径及内部错误。Cache-Control no-store；无 POST。插件中心新增「卸载事务」Tab，5 秒刷新、故障/过期快照反馈、真实 checkpoint 进度及本机恢复指引；浏览器 smoke 增加 idle、跨站拒绝和无 POST 验证。
- database-namespace.ts 复用 SDK resourceIdentity 与完整图校验，要求 database/business + data.own 声明；生成稳定 SHA256 命名的 PostgreSQL schema/NOLOGIN 受限角色、归属 marker、当前 revision/manifest 摘要。事务式 CREATE-only SQL；管理员拥有 schema，插件角色仅 USAGE 及由管理员创建表/序列的限定默认权限。已有角色/命名空间冲突拒绝，禁止自动认领、DROP 或 purge。
- 新增独立 Kernel PostgreSQL isolation workflow：官方 PostgreSQL 17 隔离容器，无网络/端口，真实 psql 验证同 key 跨 owner 不共享、双向拒绝、NOLOGIN/无管理权限、禁止 CREATE/SET ROLE/DROP、重复创建拒绝且原数据保留。两项纯函数测试覆盖稳定命名及声明拒绝。专项 CI 尚待实际完成。
- 数据库阶段仅内部 provisioning plan 与真实专项 fixture。遵循架构 PostgreSQL + Drizzle，生产 hardened database baseline、管理员身份、broker 授权、现存对象归属复核与兼容迁移仍待实现；未接入实际安装/卸载，旧静态/managed profile 继续拒绝 database。未增加第三方依赖、生产 DB 连接、SDK/HTTP 写接口、共享 lockfile 或数据迁移。单独文档记录，最新完整 CI 待核实。

## D-05d：真实进程故障注入与本机联合卸载 CLI
- 基线 #35 head 3906ad2，Foundation CI 48605750456 core/OCI/application 全通过；独立 live probe 失败。main 2343845；检查其他 #21/#45/#46/#48/#49/#50/#51，当前无本轮路径交集。保留独立 Draft 与集成窗口合并职责。
- 新增 scripts/plugin-catalog-removal.ts 本机 CLI（直接 node 调用，暂不改共享 package.json），status/preview/start/resume；start 需完整图 token、--keep-data 和 --confirm-target 精确 ID；resume 需日志 planHash 与 --confirm-local-resume。只保留业务数据；HTTP 无写入口。调用同一 coordinator/生产四根配置。
- status 只读观察，无外层/日志锁获取、无 mkdir/恢复；显示 operationId/target/planHash、checkpointed/total、步骤、外层与日志锁是否存在。checkpointed 是持久确认数，实际删除可能领先一步；锁存在不区分活动或遗留。异常工件提示 inspection-required，坏日志拒绝。并发快照可能过时，需刷新。
- 内核内部 observer 仅在实际 step 返回且 registry/approval/receipt 锁释放后及 checkpoint 完成后触发；生产 CLI 不传入。新增 2 项真实独立子进程 SIGKILL 测试，在 managed child 删除后、checkpoint 前/后中断；确认外层锁、持久日志、普通写门和真实状态，再在隔离 fixture 验证唯一进程退出且无内层锁后移除外层锁，通过 CLI resume 恢复父级。另 1 项 CLI 确认/keep-only 测试。
- 生产恢复必须先停旧版本/确认全部写入者退出、核实运行收据及实际容器、检查内层锁/静态事务与日志工件，再由操作者按实际证据解除遗留锁；CLI 不提供自动删锁或 purge。未承诺断电耐久或任意故障点自动恢复。最新 CI 待核实；无 SDK/HTTP/数据库/依赖变更。

### 本机命令（先停用全部目标、撤销 managed 审批、确认无未决运行）
- `node --experimental-strip-types scripts/plugin-catalog-removal.ts preview <id>`
- `node --experimental-strip-types scripts/plugin-catalog-removal.ts start <id> <token> --keep-data --confirm-target <id>`
- `node --experimental-strip-types scripts/plugin-catalog-removal.ts status`
- `node --experimental-strip-types scripts/plugin-catalog-removal.ts resume <planHash> --confirm-local-resume`

## D-05c：内部联合卸载执行器与物理归属
- 基线 #35 head 68bdad7，CI 48604995366 core/OCI/application 全成功，独立 live probe 失败；另行 family workflow 48604996137 本轮开始在执行。继续原 Draft，提交前核实。
- 新增 CatalogRemovalCoordinator，内部 preview/start/resume：完整图 token、目标显式确认、全部目标 disabled、保留业务数据。发布 journal 前检查全部静态业务归属与 managed 撤销审批/未决收据；执行时逐步复核全部剩余目标、使用原 registry 适配器删除单个叶节点、观察实际结果后 CAS 写 checkpoint；异常保留 journal 以阻断正常写入。无公开 CLI/HTTP 入口，未开放 purge。
- outer lock 回调引入仅活动期有效且绑定真实根目录的 RemovalScope，注册表内部 step adapter 重新读取 matching journal/完整图并确认精确 next/source/revision；静态复用原事务的 installed-only rename，managed 保留审批、镜像及收据。禁止任意路径或跳过步骤；遗留外层锁仍需人工确认进程退出后解除。journal store 拒绝额外遗留工件，保留原 fail-closed。
- 静态物理资源校验复用原 owner signature，要求已声明业务目录及子目录存在且真实目录；不遍历或删除业务内容，保留数据允许原版本重装。所有资源保持 keep；数据库及共享引用清理未开放。
- 新增 2 项真实配对 registry 集成测试：旧 token、确认、活动审批、历史收据、篡改 owner/缺目录、实际联合卸载与保留重装；真实 child 删除后未 checkpoint 的恢复、过期 scope 与写门。模拟中断位置而非 SIGKILL，下一轮补真实进程故障注入与受控 CLI。最新 CI 待核实；无公共接口、依赖或数据库变更。

## D-05b：两项并行任务 — CI 修复与事务写门
- 基线 feat/kernel-removal-journal 42b72ab，push CI 48600914091 core/真实 OCI 成功；typecheck/build 通过，application 在 Chromium columnheader 可见性断言超时；live probe 失败。调整表头为 DOM 附着检查、期望状态为独立 span，并继续验证真实动态工具资格；保留其余浏览器流程。#35 尚在旧 head a7b802c，尝试安全整合，禁止 force push。
- 共同 catalog 外层锁新增 canonical .catalog-removal 目录门。普通 static/managed 安装、启停、执行、刷新、卸载及 plan 在持锁后先检查目录，任何日志（含完成待清理）、遗留锁、异常文件均 fail-closed，释放自身 outer lock；空目录允许正常操作。检查不创建、不修改、不自动清理事务状态。符号路径拒绝。
- 新增内部 withCatalogRemovalJournal 入口与同一锁域，提供专属日志 store 回调；当前仅日志发布/恢复 checkpoint 原型，未连接生产 CLI/HTTP 或实际卸载执行器。正常写入不能在回调中重入；恢复执行须后续通过受限内部适配器。紧急 requestDrain/stop/recover 与审批撤销保留原独立通道，观察型读取仍保留；直接嵌入未配对的 ManagedTools 仍不加入共同锁域。
- 新增 2 项真实配对注册表/日志门测试，覆盖重启、旧/完成日志、损坏文件、遗留锁、符号目录、失败释放外层锁与原数据保留。最新 CI 待核实。无 SDK/HTTP/CLI/依赖或数据库格式变更。联合卸载仍关闭。

## D-05a：联合卸载事务原型与资源归属
- 本轮 PR #35 head a7b802c，CI 48598283419：真实 OCI 已成功；core 旧 fixture 使用占位 manifestHash 导致 matched 断言失败；application OCI fixture 两处 TS7022；独立 live probe 失败。修正测试真实摘要、私有摘要不外泄断言与显式类型标注，继续原 Draft（提交前复核）。
- 新增 catalog-ownership.ts：复用 SDK resourceIdentity，按卸载范围区分 runtime 清理、business 保留及显式 purge 要求。逻辑声明不映射物理文件/SQL，镜像与审计独立保留。
- 新增 catalog-removal-journal.ts：仅 keep-data，完整图与逆拓扑范围、全部目标 disabled、精确 revision 和 manifest 摘要、操作 ID 与计划摘要；恢复观测验证当前图、剩余范围、已移除前缀，最多允许一个已执行但未写 checkpoint 的步骤，其他歧义拒绝人工核查。
- 新增 catalog-removal-store.ts：独立本地文件 checkpoint、原子 rename、单活动日志、CAS 逐步更新、显式完成清理；拒绝坏日志、符号路径与陈旧锁。不保证断电耐久，不自动清理遗留锁。当前仅原型，未接入生产写门或执行器，日志记录不构成授权；需要下一轮统一 gate、权威审批/收据/所有权、静态批量事务适配及逐步故障注入。
- 新增 3 项核心测试覆盖所有权、范围/身份变化、重启与 CAS；最新 CI 待核实。无公共 SDK/HTTP/CLI/数据库/依赖变化。保持联合卸载禁止，独立交接，集成窗口负责合并。

## D-04b：混合关系 OCI 验收、目录投影与管理界面
- 本轮基线 PR #35 head daabf07，CI 48596070936：core 唯一失败为测试 fixture 重复声明 parent/普通依赖，先触发 SDK 正常拒绝；修正 fixture 为合法普通依赖以实际命中 profile 拒绝。application、OCI、live probe 已通过。
- 真实 OCI managed stop/crash 两场景均安装静态父级并启用；验证活动锁阻断父级停用、清理后父级停用保留子级期望、卸载父级明确阻塞，子级 finalize/revoke/uninstall 后再移除父级。保留原停用请求与真实运行清理验收。
- 统一目录只读投影新增 eligibility、blockedBy、draining、runtimeLocked；审批核查 ID/规范 Manifest 摘要、版本、镜像与 profile，未决收据/停用请求阻断；锁占用/缺少观察时资格 unknown。全程快照、非运行授权，无新写入口。混合卸载 blocker 单列。
- 统一目录 UI 显示期望开关、资格、父级、停用中与阻断原因；关系详情提示先独立卸载 managed 子节点。新增投影测试、扩展 Chromium 验收断言。现有字段保留，HTTP GET 增量字段，旧客户端可继续读取；无 SDK/数据库/依赖变化。
- 检查其他在途 #21/#39/#40 文件列表，本轮内核、目录组件与测试无路径交集。最新 CI 待核实；仍仅支持静态父级→managed tool，实际执行须原有锁与审批复核；联合事务后续开发。

## D-04a：静态父级与 managed 离线子插件
- 本轮开始 main bcd2694，PR #35 head 53aa63c 的 CI 48595556953：core、真实 OCI 成功，独立 live probe 失败（外部探测），application 尚在执行。提交前复核分支归属。
- 仅开放 managed tool 叶节点的单向 static parent；managed 普通 dependencies、managed 父节点、静态依赖 managed 继续拒绝。安装在共同锁内验证完整候选图与支持范围；旧审批仍绑定精确 Manifest，旧包/独立工具不变。
- 实际启用/运行沿用 D-03b 权威图资格检查。静态父级/祖先停用在 catalog + static 锁下读取运行收据；任何版本的受影响 managed 子节点未决收据阻断停用，持锁活动执行也阻断。静态停用只更新父级，保留后代 desiredEnabled；恢复后逐次重新检查准入，不自动启动任务。
- 静态卸载预检显示受影响 managed 子节点为显式 blocker；plan 在共同锁域计算，混合级联删除仍禁止，须先独立停用、撤销审批、卸载动态子节点。旧 keep/purge 和二次确认仍保留。读取 plan 可能因活动写锁 fail-fast。
- 新增可选内部 runtimeRoot（生产通过 LIFEOS_RUNTIME_HOME；自定义配对存储需要显式配置才能停用混合父级）。同版本、同配置的合作进程仍是安全前提。无公共 SDK/CLI/HTTP 请求签名、依赖、迁移变化；内部支持范围和错误语义扩展。
- 新增实际注册表/审批/收据集成测试，扩展图支持范围测试；真实 OCI 混合父子场景下一轮接入。最新 head CI 待核实。集成窗口负责合并；全局文档及其他业务不改。

## D-03d：真实 OCI 停用验收与只读观察
- 基线 main bcd2694（集成窗口已合并 PR #32），其 head 04a6dc4 的 CI 48595003270 四个 job 全通过。新独立分支 feat/kernel-drain-oci-verification。
- 扩展 drain-status：返回 managedLocked、runtimeLocked、receiptObservation（unavailable/busy/unresolved/clear）、该 ID 未决收据的 runId/version/state、advisory。无锁观察不触发 Docker、不取得写锁，读取期间注册 revision 变化则拒绝；clear 只表示观察到收据清空，不能推断容器已停止或允许 finalize。
- 扩展真实 OCI active smoke：在原 non-managed stop/crash 与 managed crash 基础上加入 managed stop；活动容器期间通过真实 CLI request-drain，核对持锁和 pending 观察，finalize 拒绝；正常 stop 与 SIGKILL/recover 分别验证持久标记、实际容器消失、收据清理、阻断新 run、finish-drain 完成及卸载。隔离 fixture 确认唯一进程退出并恢复后才解除遗留协调锁；不自动删除生产锁。
- 扩展核心 drain 测试，验证持有 managed 锁时仍可观察、busy/unresolved/clear/unavailable 与未决 ID；旧命令与 token 保持。CLI drain-status 增加只读字段，内部依赖新增可选 observeRuns。无 SDK、HTTP API、数据库、依赖或其他业务变更。
- 最新 head CI 待核实。当前生产仍需人工调用既有 stop/recover；保留独立 managed 限制，混合父子边及联合事务继续禁止。下一轮优先推进跨注册表单向安全父子关系设计、授权和调度隔离。

## D-03c：持久停用请求与收据清理确认
- 本轮开始 main 877aeb5，PR #32 head 4e7c59c 的 CI 48594235832 四个 job 全成功。继续独立分支，提交前重新核实归属。
- 新增 managed-drain.ts：以插件 ID、installationId、stateVersion 的 SHA256 绑定 .drain-<hash> 目录，原子 mkdir、幂等、异常标记 fail-closed。读取器识别安全标记目录。停用请求可在现有运行锁占用期间通过原子收据读取登记；无锁读取只用于请求/观察，不作为清理确认。
- 新增 CLI request-drain <id> <token> --confirm-local-drain、drain-status <id>、finish-drain <id> <token> --confirm-local-drain；保留既有命令。request 不执行 stop、不宣称停止；run 在准备及最终准入点拒绝同 revision 标记，已准入运行仍可能启动/完成；finish 在 catalog/managed 锁中核实 revision、规划及所有历史未决收据清除后提交 disabled，再清理旧标记。运行期间通过现有 stop/recover 通道由操作者控制；finish fail-fast，重试前刷新。
- 旧 disable 继续只保存期望状态、允许应急停用，重启用仍须审批和未决收据检查。旧 revision 标记不会影响重装/新版本；崩溃或并发旧请求可能留下无效标记目录，当前保留、待安全 GC；不可自动删锁。持久性指正常文件系统与进程重启，未承诺断电 fsync 或分布式一致性。
- 新增 2 项测试：真实持久审批/运行收据及注入活动运行、独立实例请求、持锁拒绝 finalize、后续调度阻断、未决收据阻断、清理后停用、旧 token 与兼容 disable。CI 待核实。SDK/HTTP API/数据库格式保持，新增本地 CLI 命令及 managed store 内部标记目录（旧二进制升级前停机）。
- 仍限制独立 managed tool；未开放混合依赖、自动主动停止、跨表事务。下一轮优先扩展真实 OCI 活动停用与异常恢复验收，完善调度门状态观察。

## D-03b：权威准入与实际启停/运行门
- 基线 main 36c869f（集成窗口已合并 PR #30），其 PR CI 48593113777 四个 job 全成功。新独立分支 feat/kernel-runtime-admission。
- 静态启停调用 planCatalogActivation，保留旧 token、错误语义与独立依赖限制。managed 停用调用规划，启用在现有 approval 锁及未决收据检查后，由 catalog-admission.ts 核实审批 ID、规范 Manifest 摘要、版本、digest、profile、注册 revision 与期望开关，仅目标标记 ready。其他动态模块仍 unknown。
- managed run 在外层 catalog/managed 锁内先用真实 approval 与收据检查及图规划；释放审批锁后由实际 adapter 再次获取并核对审批及 ID。新增执行层在 receipt 锁内再次检查任何版本的该插件未决收据，再调用 Docker，关闭检查与执行之间的收据竞态；不改变非 managed 实验路径。仍保留 daemon/镜像/隔离检查。
- 新增 2 项 node:test：真实持久 approval/receipt store、旧版本 pending、撤销/替换审批、阻断执行与实际 adapter 在 Docker 调用前拒绝。当前 CI 待核实；保持公共 SDK/API/CLI 签名、依赖、数据格式及业务插件行为。
- 决策：准入证据来自现有锁内检查，未引入新持久许可；运行时复核仍独立，审批可在两次检查间变化并导致拒绝。停用只保存期望，未承诺停止遗留容器；混合边继续关闭。
- 下一轮：建立停止新调度、活动运行确认、可恢复停用事务设计与故障测试，逐步开放混合依赖。

## D-02c / D-03a：真实进程竞争与有效状态规划
- 基线 main ce39be4（集成窗口已合并 PR #26）；D-02b head 20a3ca6 的 PR CI 48592469905 四个 job 全通过。新分支 feat/kernel-activation-planning；集成窗口统一合并。
- 新增独立子进程锁测试：真实进程持锁，另一个生命周期写入被拒绝，正常退出释放；SIGKILL 后遗留锁继续阻断，隔离测试确认唯一持有者退出后才人工解除并验证原状态继续使用。既有 OCI 崩溃恢复 fixture 保留。
- 新增内部 catalog-activation.ts：复用完整图校验，依赖优先推导 desiredEnabled 与 eligibility，managed admission 缺失/阻断 fail-closed，传递父子/依赖阻断。模拟单一目标开关，保留后代期望状态；计算失去资格的逆拓扑顺序、恢复资格的正拓扑顺序与停用时全部结构影响范围（含原已不具资格节点）。拒绝过期目标 revision、无效图及不满足准入的启用。
- eligibility 仅为图资格，不能推断实际进程健康、停止或运行许可。规划器未接入真实写入，未允许混合边；实际执行需在权威锁域重新校验审批、收据、调度门、活动任务和可恢复事务。
- 新增 5 项 node:test（4 个状态规划、1 个真实进程测试）；当前新 head CI 待核实。无公共接口、依赖或数据格式变化。仅内核及专属交接文件。
- 下一轮优先落实权威 admission 证据与状态规划接入，保持现有 managed 独立限制，随后推进停止新调度、实际停止确认及联合事务。

## D-02b：权威注册表写入预检
- D-02a head febf3c9 的 PR CI 48591778399 四个 job 全通过；本轮开始时 main aad37dc，PR #26 尚在途，继续同一独立分支（提交前再次核实）。
- 从 managed-tools 提取原有收据校验及读取至 managed-registry.ts；保持 schema 1、ID、审批与 digest 校验。静态写入口在共同锁内读取 managed peer（拒绝遗留锁、无效收据），随后取得静态锁并恢复事务后投影真实安装 ID/stateVersion；managed 写入口在共同锁及 managed 锁内读取静态权威 revision。
- 所有八个写入/运行入口检查完整图及独立注册表限制，安装/卸载额外调用 D-01 planCatalogWrite；静态仍校验原卸载 token、数据决定与二次确认，managed 仍校验原审批/未决收据。联合卸载范围必须与旧单表范围一致。尚不接受跨表边；旧重复 ID/无效 peer 需人工修复，禁止自动删数据。
- 静态生产构造器识别 LIFEOS_PLUGIN_HOME，读取对应 LIFEOS_MANAGED_HOME；自定义静态存储默认隔离，嵌入调用必须明确传 managedRoot。ManagedTools 注入实例仍需 coordinationRoot。共同锁域依赖同版本合作进程和统一配置。
- 新增 3 个核心测试，验证真实收据、旧 token、损坏/遗留 peer 锁、旧重复 ID 阻断及跨表边限制。CI 待核实；无公共 SDK/API/CLI 签名、依赖、迁移或其他窗口业务变更；内部构造器新增可选参数。
- 下一步：验证跨进程故障、恢复与锁作用域，设计有效状态、停止调度与事务协议后再支持混合父子依赖。

## D-02a：注册表外层协调锁
- 基线 main 748cffe（集成窗口已合并 PR #22）；D-01 head 04cce65 的 push CI 48590771998 四个 job 均成功。D-02a 独立分支 feat/kernel-catalog-coordination，保留 D-01 已合并成果，未继续修改已关闭的 PR。
- 新增 catalog-write-lock.ts：以 LIFEOS_PLUGIN_HOME 解析的静态存储根为共同锁域，mkdir 原子获取 .catalog-write.lock，竞争立即失败，普通退出 rmdir；既有锁、异常文件及符号根安全拒绝。进程崩溃保留锁，不自动猜测持有者。
- FilesystemSupervisor install、setEnabled、refreshStaticPage、uninstall 与 localManagedTools install、setEnabled、run、uninstall 共用外层门；现有 CLI/Web 复用方法，不改请求或 token。ManagedTools 直接注入测试/嵌入实例须显式指定 coordinationRoot 才加入跨注册表锁域；本机生产 factory 固定配置。
- 锁序：catalog → managed → static（安装时碰撞检查，读锁结束后再进入 approval）/approval → receipts；静态写入为 catalog → static。读查询保留原锁，静态读可能触发既有事务恢复；独立审批、实验 stop/recover 仍用既有锁，不接入 catalog，避免阻断活动运行停止与恢复。managed run 保守持有外层锁到实际执行返回。
- 新增 4 项 node:test；扩展真实 managed 进程崩溃 fixture，验证遗留协调锁阻止生命周期操作、确认原进程退出并实际恢复容器后才移除锁。当前未实现自动遗留锁恢复或跨注册表 saga。
- 本地 git ls-remote 因 DNS 失败；完整 CI 依赖 GitHub Actions，D-02a 新 head 结果提交后核查。无依赖、迁移、SDK/API 签名改动，不触碰全局文档、业务插件或其他窗口 PR。核查 #21/#23 文件列表，当前无路径交集。

## D-01 已完成内容
- 内部 catalog-write-plan.ts 复用 SDK 完整图验证，模拟 install、replace、uninstall；校验重复 ID、精确版本、循环、后代逆序和外部依赖阻塞。绑定声明、来源、期望开关、revision 与请求。
- 新增 6 项核心测试；仅内部图预检，仍未连接权威执行。managed 独立离线工具限制保持原样，预检 token 不构成授权。

## 协调声明
- 新的合作锁协议要求同一套 LIFEOS_PLUGIN_HOME 且所有实际写入进程使用相同版本。升级时必须停止旧 Shell/CLI/运行任务，再启用新版本；旧二进制、直接篡改存储或配置不同根目录可绕过协调。锁仅用于可信本机同一文件系统，不提供分布式锁、断电保证或授权。
- 其他窗口沿用 Manifest v1、静态包与刷新接口；竞争时可能收到既有 store locked 类错误，刷新后由操作者重试。新锁遗留时须确认所有写入者已停止，依次核实注册表/运行收据及恢复，再人工解除；严禁直接批量删锁。
- 集成窗口负责合并及全局文档。

## 下一轮
1. 核实 D-02a 新 PR 最新 head 的 core、application、oci-experiment、独立 live probe；通过后交集成窗口。
2. 持久停用与收据观察已接入，真实 OCI 停用/恢复测试已扩展，按最新 CI 验收。
3. 静态父级→managed 离线叶节点已开放首个切片；待真实 OCI 混合关系验收与联合事务。其他 mixed edge 与动态运行 profile 暂保持关闭。
4. 资源归属、数据库隔离、升级/回滚、权限与任务调度。
