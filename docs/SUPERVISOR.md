# 文件 Supervisor（阶段 1）

本机可信操作者 CLI，非运行时沙箱。LIFEOS_PLUGIN_HOME 默认 .lifeos/plugin-store，独立于原型 modules.json。目录必须由本机用户独占，禁止其他进程绕过管理器写入。不要部署公开服务。

- installed/<SHA256(id)>/receipt.json、payload/dist、runtime：真实程序与运行文件。
- business/<SHA256(id)>/owner.json、资源键目录：保留业务文件。当前仅文件，数据库资源明确拒绝。
- transactions/<uuid>：暂存安装或卸载移动文件；.lock：互斥目录。
- 安装验证包、完整依赖集合、精确版本，保留数据签名必须匹配原版本及资源集合；安装失败撤销新建资源。
- 卸载生成受影响子树、依赖阻塞和业务文件归属；令牌绑定当前安装收据，重装后失效。显式保留或二次确认删除；仅删除受管理的独占目录。
- 卸载移动失败时尝试逆序恢复；清理失败不得报告成功，遗留事务阻断新操作。

## 恢复边界

新增持久化 journal.json 和原子发布的事务目录；提交标记前恢复会逆序回滚，提交标记后完成清理。stage-* 尚未发布，garbage-* 已完成外部变更，可在下一次持锁操作清理。未知、损坏或歧义事务拒绝自动处理。进程异常留下 .lock 时，先停止所有管理操作、备份 store、确认没有活跃操作者；仅经人工确认后解除遗留锁，再运行 plugin:list 自动恢复已知事务。禁止直接删除事务目录。没有 fsync/断电恢复保证。跨进程锁仅约束合作 CLI，同一用户恶意并发修改不在保证范围内。没有可信签名、进程隔离、数据库权限、运行时启停或升级。仅开发测试环境使用。

验收：新增模拟进程中断、提交前回滚、提交后清理、歧义阻断与暂存失败测试；pnpm test 包含真实临时目录中的安装、保留、重新安装、清除、依赖阻断及残留检查；CI 执行 CLI 全流程。生产使用还需事务恢复、审计、安全隔离与浏览器验收。

## 本机 Web 管理（开发分支）
打开 /plugins，选择本地包并检查，确认后按 SHA-256 绑定相同字节安装。卸载需先获取当前计划，界面默认保留业务文件，选择彻底删除时输入目标 ID。API 仅接受回环 Host 和同源写入，限制上传大小；UI 与 CLI 共用 LIFEOS_PLUGIN_HOME，禁止公网及反向代理。仍不执行或展示插件自身 HTML，且未提供身份认证、自动升级、持久化审计或 SSE 进度。

## 静态启停（开发分支）
receipt.json 新增 desiredEnabled / stateVersion，旧收据默认停用，首个启停操作原子替换收据；无需批量迁移。安装默认停用，父级或依赖停用仅使子级有效状态暂停，保留其独立开关。状态令牌绑定所有收据，防止过期操作。预览仅读取有效启用插件声明的 HTML，逐层检查目录与文件；Web 返回 JSON 并使用 React 转义文本展示，不解析 HTML，不执行任何插件脚本，不提供原始 HTML 路由。真实 UI 渲染、进程隔离与权限授予仍待实现。当前仍仅可信本机；禁止公网及反代。

## CLI 启停
`pnpm plugin:status` 返回真实状态及 token；`pnpm plugin:enable <id> <token>`、`pnpm plugin:disable <id> <token>` 使用与 Web 相同的锁和状态校验。每次操作后使用新 token。原 plugin:list 输出保持兼容。当前启停控制静态源码访问，无进程执行；已加载内容不可强制撤回。

## 独立静态页面来源（开发分支）
第二终端运行 `pnpm plugin:serve`（与主应用共享 LIFEOS_PLUGIN_HOME），固定监听 127.0.0.1:3001。工作台打开插件预览后选择「独立页面」。服务仅接受精确 Host、GET /health 和 GET /view/<id>，每次读取均复用 Supervisor 的有效启用与入口安全检查。响应使用 CSP sandbox、脚本/连接/嵌套页面禁止、表单禁止、内联样式和 data 图片允许、frame-ancestors 限制主工作台；UI 同时使用空 sandbox iframe。无管理 API、无任意资源路由、无跨域授权或 Cookie 处理。停止服务可保留源码预览。禁止公网/反代；仅可信本机包。不能保证框内自导航或撤回已加载内容；不得视为不可信代码的安全沙箱。动态 JS、相对资源、多插件独立来源、权限与服务端执行仍待后续设计。

## 统一启动与健康状态（开发分支）
`pnpm dev` / `pnpm start` 启动两项本机服务，共享 LIFEOS_PLUGIN_HOME；工作台默认回环端口 43127、静态来源固定 3001，Ctrl+C 联动停止。端口已占用时提示退出，不接管旧服务；工作台可通过 LIFEOS_SHELL_PORT 选择其他空闲端口。保留 `pnpm dev:shell` / `pnpm start:shell` / `pnpm plugin:serve` 单独调试。管理页显示页面服务就绪、不可用或不匹配；15 秒刷新并可手动检测。不可用时退回源码，独立预览按钮关闭。健康检查是配置/连通性检查，非身份认证或全部资源健康证明。仅可信本机。

## 动态运行计划（开发分支）
按 ADR 0003 新增 src/supervisor/runtime-policy.ts，校验独立审批并生成默认拒绝的 offline-tool-v1 OCI 参数。该模块不调用运行时；文件 Supervisor 继续拒绝动态入口。待镜像预检、审批存储、受控执行、停止和清理真实验收后才开放。

## OCI 离线实验（开发分支，待 CI）
仅本机可信操作者使用 `pnpm plugin:runtime-experiment <local-manifest.json> <operator-approval.json> --confirm-local-experiment`。审批 JSON 包含 pluginId、version、profile（offline-tool-v1）、image（完整仓库名@sha256:摘要）；操作者事先可信获取并本地准备镜像。实验不自动拉取镜像，不读取上传包，不支持额外命令或 flags。默认 /usr/bin/docker 和 /var/run/docker.sock，可在本机设置 LIFEOS_DOCKER_BIN/LIFEOS_DOCKER_SOCKET 为绝对路径（仅 Unix socket）。运行前核查镜像和实际容器配置；15 秒默认执行超时、64 KiB 合并输出限制，结束后按唯一运行标签/容器 ID 清理并复查。清理失败时报告 run ID，操作者核对 Docker 容器及标签后手动处理。进程被杀、daemon 不可用或迟到创建可能残留，暂无持久化恢复；不要盲目删除所有容器。此实验并非完整不可信沙箱，不能在公网或 Web 调用。

## 实验运行收据与恢复（第十六轮，待 CI）
默认 `.lifeos/runtime-runs`，可设置 LIFEOS_RUNTIME_HOME。创建容器前写 pending 收据，记录批准镜像/插件版本、daemon ID、run ID 和容器名；清理后原子更新 cleaned 或 uncertain（丢失创建回复或清理失败），保存可确认退出码，不持久化 stdout/stderr。`pnpm plugin:runtime-experiment list` 查看收据，`pnpm plugin:runtime-experiment recover <run-id> --confirm-local-recovery` 在同 daemon 核对名称和标签并清理本次运行容器。恢复保持未决收据 uncertain，允许重复检查，currentlyAbsent 仅代表该次检查无残留。收据目录为私有可信本机数据，合作锁阻止并发；遗留 .lock 仅在确认操作者全部停止并备份后人工解除。无 fsync/断电、自动孤儿回收或迟到创建永久排除保证。独立授权中心与正式动态生命周期仍待实现。

## 运行记录查询（第十七轮，待 CI）
插件管理「运行记录」Tab 查询本机运行收据，支持状态筛选、插件/运行 ID 搜索和刷新；只返回最近 100 条摘要，当前先读取全量收据。锁存在时仍可读原子发布的收据；锁可能属于活动操作者或遗留状态。缺失目录返回空，不创建目录；损坏收据明确报错。页面不执行 Docker、不暴露 daemon/镜像或日志正文、不提供停止/恢复按钮。显式恢复仍由本机 CLI 执行。无正式动态生命周期联动。

## 独立运行审批（第十八轮，开发分支）
默认私有 `.lifeos/runtime-approvals`，可设置 LIFEOS_APPROVAL_HOME。先 `pnpm plugin:runtime-experiment approve <manifest.json> <approval.json> --confirm-local-approval`，再使用原实验运行命令；`pnpm plugin:runtime-experiment approvals` 查询，`pnpm plugin:runtime-experiment revoke <plugin-id> --confirm-local-revoke` 撤销。审批独立绑定规范化 Manifest 摘要、ID/version、镜像 digest 和 profile，拒绝静默替换；撤销后须重新显式批准。整个实验持有合作审批锁，执行中 revoke 返回锁冲突；不终止现有容器。审批存储与运行收据分离，暂无完整历史及审批 ID 关联。遗留锁须人工核实，无 Web 写操作。仅可信本机，禁止公网。

## 权限审批查询与运行关联（第十九轮，待 CI）
插件管理「权限审批」Tab 查看最新批准/撤销、版本、profile、审批 ID 和更新时间，可搜索/筛选/刷新。GET /api/runtime-approvals 为可信本机只读摘要，不调用 Docker、不提供批准或撤销。运行记录显示实际准入审批 ID；旧记录显示历史未关联。重新批准会替换当前审批记录，旧运行 ID 保留，不能推断其当前授权状态。审批和运行查询均为逐记录原子快照，最多展示 100 条，全量扫描后截取；锁仅为提示。退出码仅记录核对成功的真实容器退出结果。CLI 写入和恢复流程保持不变。

## 活动实验停止（第二十轮，待 CI）
`pnpm plugin:runtime-experiment stop <run-id> --confirm-local-stop`：读取指定 pending 收据，无需取得运行写锁；同 daemon 下核对完整容器 ID、名称和运行标签，仅对 running 容器发送停止（2 秒优雅期），复查 exited 或 absent。stopRequested 表示已发出停止调用，observed 表示检查当时状态；created 返回 not-started，不阻止后续启动。无容器删除或收据写入，原执行者负责清理和确认退出码。uncertain 使用原 recover 命令；真实执行者崩溃后需先核实其进程及 Docker CLI 均已停止，再备份并人工解除审批/运行遗留锁后恢复。禁止盲删容器或自动解除锁。仅可信本机。

## 受控 managed 离线工具（第二十一轮，待 CI）
本机操作者预先可信准备 digest 镜像与 manifest/approval JSON（ID 以 managed. 开头，kind=tool，无 parent、dependencies、UI、Kernel capability 或业务资源）。先按实验 CLI approve，再 `pnpm plugin:managed install <manifest.json> <approval.json> --confirm-local-install`。`pnpm plugin:managed list` 获取 stateVersion；`pnpm plugin:managed enable <id> <token>`；`pnpm plugin:managed run <id> --confirm-local-run`；使用当前 token `disable <id> <token>`，按原审批 CLI revoke，再 `pnpm plugin:managed uninstall <id> <token> --confirm-local-uninstall`。安装默认停用，执行独立校验原审批 ID 和 Linux daemon 最小基线；审批变更需重装。活动运行持有 managed 锁，停止仍用实验 stop CLI；崩溃需确认所有执行进程停止并人工核实遗留锁。卸载要求无未决收据；uncertain 目前仍需后续安全终结协议。仅删除登记，保留操作者预拉取的共享镜像及审计记录，无业务数据。独立目录 LIFEOS_MANAGED_HOME（默认 .lifeos/managed-tools），不接入静态包管理、依赖图或 Web。旧实验入口拒绝 managed.*，新静态安装保留该前缀；已有同名静态收据需人工核查。仅可信本机使用。

## 动态工具只读管理（第二十二轮，待 CI）
插件管理「动态工具」Tab 显示注册记录、名称/ID、版本、启用设置、当前审批 ID 匹配情况、查询时间与锁提示。支持搜索/刷新；不取得 managed 写锁、不调用 Docker、不公开镜像或状态 token，最多返回 100 条。跨注册表和审批快照非事务一致，实际执行仍核查完整条件。安装检查已有静态同名插件；当前仍通过 CLI 修改。未决 uncertain 收据终结尚未实现，维持阻断；仅发现不存在不能证明迟到创建已终结。

## 恢复清理终结（第二十三轮，待 CI）
原 recover CLI 返回 observation=removed/absent。持有收据锁、核对 daemon 与容器名称/标签/完整 ID，实际 rm 成功并检查残留后，记录 cleaned 及 cleanupEvidence（execution/recovery、容器 ID、观察时间、前一状态）。若仅观察到缺失，pending/uncertain 保持 uncertain；已 cleaned 记录重复检查保持终结及首次证据。原执行者的已确认创建与常规清理规则保留；丢失创建回复后若实际找到并移除也可终结。清理状态与执行成功及退出码独立，未知退出码留空。运行记录页面仅显示恢复清理标识，不暴露容器 ID。崩溃仍须明确确认所有执行进程退出后备份并人工核查遗留锁；不得伪造记录。managed 安装/运行/卸载对未决记录的阻断保持，仅经过验证的 cleaned 可以解除。已恢复但从未找到容器的记录仍待进一步终结设计。

## 统一插件目录（第二十四轮，待 CI）
GET /api/plugin-catalog 与「统一目录」Tab 展示实际安装的静态插件和 managed 工具，按来源/名称/ID 查询，查看父子、依赖、反向依赖及停用/卸载结构影响。完整图使用 SDK 校验重复 ID、缺失关系、版本及循环，最多 200 项，超限或损坏明确报错。静态 status 获取既有锁并可正常恢复事务；managed/approval 快照不取得写锁。跨注册表非事务一致，查询失败标注旧快照。实际启停卸载继续走既有入口与权限/资源/收据验证，目录预览不是执行计划令牌。见 ADR 0004。

## AI 产品情报首个业务插件（第二十五轮，待 CI）
运行 `pnpm ai:intelligence .lifeos/exports/ai-intelligence-YYYYMMDD.lifeos-plugin`（替换为未使用文件名），通过 /plugins 检查、安装、启用、独立预览和卸载。收集官方 Codex/Gemini CLI latest 和最近 10 条；全部失败不生成，部分失败明确标记。刷新暂用先生成并检查新包、卸载旧包再安装启用；无自动覆盖、无业务数据资源。卸载仅删除实际安装副本，导出文件与开发源码由本机操作者管理。详见 plugins/ai-intelligence/README.md。

## 静态情报原地刷新（第二十六轮，待 CI）
已安装且实际启用 ai.intelligence 后，可信本机执行 `pnpm ai:intelligence:refresh --confirm-local-refresh`。先取 activation token 与旧 HTML SHA-256，锁外采集；四个请求全部成功后在原锁内核对启用、完全相同 Manifest、原内容摘要及无资源单入口限制，使用同目录原子 rename 替换 HTML。失败保留原快照；并发刷新、停用或其它状态变化会拒绝过期计划。安装身份、开关、依赖、卸载令牌不变；重新打开独立页面或刷新浏览器查看。仅内容替换，无通用包升级、历史回滚、自动调度或 Web 写操作。进程强制终止可能遗留临时文件，卸载时随安装副本清除；无 fsync 断电保证。
