# 技术架构（设计基线）

- Shell：Next.js App Router、TypeScript、shadcn/ui、Tailwind；固定插件动态路由入口。
- Kernel：插件注册、权限、数据、任务、事件、通知的公共契约。
- Supervisor：独立插件包的验证、安装、启动、停止、升级、卸载与恢复；初期可同仓库，运行隔离按需求落实。
- Plugin SDK/CLI：版本化契约、脚手架、校验、测试、打包。
- Native / Service / Tool / Composite：独立构建前端与后端进程、容器/API、CLI/Agent、组合插件。
- PostgreSQL + Drizzle：核心与插件专属 schema，受限角色；跨插件通过公开接口。
- pg-boss + Worker、SSE：后台任务与真实事件进度；按需引入。
- NextTrace、MTR、Globalping、curl：优先复用现有探测实现。

Next.js 静态打包模块的禁用不等同于物理卸载。须用独立构建产物及运行目录验证真正插件生命周期。外部插件的前端来源、进程、凭据与数据访问隔离需要单独安全验收；严禁将任意代码或命令暴露到公网。

## SDK 当前落地
packages/plugin-sdk 为无运行时第三方依赖的 TypeScript 声明校验包，统一 API 版本、精确依赖、资源归属与入口路径；scripts/plugin-validate.ts 提供离线校验。为支持无依赖 CI 核心测试，当前使用小型显式校验器，后续根据需要评估 Zod 或 JSON Schema。独立执行与真实资源清理属于 Supervisor 的职责。

## 小型插件包
开发者 CLI 生成独立静态入口，SDK package.ts 提供受限 JSON 文件包及 SHA-256 校验；此阶段不依赖归档库，不进行解包或执行。后续独立 Supervisor 消费已验证包，并增加来源信任、事务化落盘、进程和前端隔离。大型插件优先评估成熟 OCI/归档机制。

## 文件 Supervisor 阶段 1
src/supervisor/filesystem.ts 消费 SDK 的已验证包，在独立用户私有目录中安装程序、分离业务文件及运行文件，使用互斥目录和暂存重命名进行受控变更。安装收据是当前文件登记来源，独立于原型 UI。数据库和实际执行仍待实现。详见 docs/SUPERVISOR.md。

文件事务层采用严格枚举的资源区域及哈希键，记录操作方向、移动项与提交标记；恢复先检查全量路径状态，提交前回滚、提交后清理。事务不接受任意绝对路径。合作锁下自动恢复已知事务，遗留锁和歧义状态需人工处理；当前仅承诺进程中断场景，不保证断电持久性。

本机 Web adapter 位于 app/api/plugins，复用文件 Supervisor；/plugins 独立于规划模块登记。上传仅有限体积原始字节、SHA-256 预览绑定，删除计划由服务端校验。禁止插件内容通过 Shell 同源渲染，后续隔离执行独立设计。

文件收据成为静态插件启停状态来源，独立 stateVersion 防止旧状态令牌重放；Web adapter 计算依赖图有效状态，按声明入口安全读取 HTML，经 JSON 传输及 React 纯文本转义展示。出于安全边界，暂缓 iframe 渲染，直到独立来源及导航控制完成。真实运行时与权限仍待建设。

## 静态页面独立来源
新增 Node HTTP 只读服务 src/supervisor/static-origin.ts，固定 loopback 3001，Shell 3000。仅声明入口和 health，无管理 API；状态和文件读取仍由现有 Supervisor 控制。CSP sandbox + iframe sandbox 禁止脚本、表单及外部子资源；纯文本源码检查入口保留。显式启动独立服务，不改变应用依赖锁。此为可信内容静态预览阶段，尚不支持不可信代码、独立每插件来源、任意导航控制或后端运行隔离。

## 统一本机服务管理（开发分支）
`scripts/lifeos.mjs` 以 Node 子进程管理 Shell 与静态来源，分别监听回环端口 `LIFEOS_SHELL_PORT`（默认 3000）和 3001。父进程将 Shell 端口传给静态服务，用于生成精确的 `frame-ancestors`；同时规范化共享 store，预检端口并有限等待健康检查。子进程意外退出时停止同组进程。健康探测固定 URL、禁止重定向、1.5 秒超时，并比对服务标记与存储路径摘要。摘要只用于匹配配置，不证明身份或数据可用性。当前无守护式重启、跨主机编排、动态插件进程权限或正式认证。

## 动态运行隔离方向（ADR 0003）
选择成熟 OCI 容器运行时作为动态 service/tool 的隔离方向；Shell 不直接执行上传代码。初期 offline-tool-v1 计划要求操作者独立批准精确 ID/version 和镜像 digest，固定无网络、无挂载、非 root、只读和资源限制。当前仅纯函数计划校验，无容器启动。后续镜像预检、审批、受控 adapter、每插件来源与 Kernel broker 分阶段落实；见 docs/adr/0003-dynamic-plugin-isolation.md。

第十五轮按 ADR 0003 新增 OCI 实验 adapter（开发分支）：从批准的 digest 解析本机不可变镜像 ID，拒绝声明持久卷，创建后核查容器实际配置再启动；固定 Unix socket、隔离 Docker CLI 配置、限制输出/时长、校验退出状态及按运行标签清理。仅操作者本机实验 CLI；不接入 Shell、安装收据或动态启停，尚无 daemon 安全基线及持久化崩溃恢复。

实验 OCI 收据在创建前持久化，记录批准身份和 daemon/运行归属；清理后原子替换状态。显式恢复复用所有权检查且绑定 daemon，uncertain 保留供重复核查。当前无持久化授权撤销、自动遗留锁处理或断电保证；与静态安装收据分离。

第十七轮（开发分支）：运行收据初始发布也使用锁内原子重命名；只读查询不取得执行锁，通过独立 GET /api/runtime-runs 返回最多 100 条最新摘要，不调用 Docker。状态是历史收据，锁只是提示；完整事务一致快照、长期分页归档及实时容器查询仍待实现。

第十八轮独立 RuntimeApprovals 持久化存储为本机执行入口的准入门，绑定规范化声明摘要和镜像 digest；审批锁覆盖整个实验，撤销仅影响未来准入。未建立正式 Kernel broker、签名或跨进程即时停止。低层 adapter 测试函数不等于公共执行入口。

第十九轮：RuntimeApprovals 提供不获取写锁的只读快照，Web 仅获取经字段投影的摘要。实际准入的审批 ID 通过内部 adapter 写入运行收据，可核对历史执行与批准身份；当前最新审批状态不代表历史状态。退出码仅依据核对成功的容器退出状态记录。旧 schema 1 收据保持兼容。

第二十轮：本机显式停止通道只读 pending 运行收据并检查 daemon/容器所有权，允许与执行锁并行；仅向已经观察为 running 的容器发送 stop。执行进程仍独占最终收据及清理。停止返回观察值而非事务性的取消许可；不存在/未启动的容器可能稍后启动，迟到创建仍需人工核查。无 Web 控制或自动重启。

第二十一轮引入独立 ManagedTools 注册表，复用 RuntimeApprovals、RunReceipts 和受控 adapter。锁顺序为 managed → approval → receipts；安装/启用/执行与卸载检查均默认拒绝未满足门槛的请求。daemon 基线为 Linux cgroup v2、资源控制和默认 seccomp；仅初步检查，不替代完整隔离验收。共享镜像由操作者准备，卸载当前只删除注册记录，不删除共享镜像和审计。静态/动态统一依赖、程序归属与资源事务尚待实现。

第二十二轮：managed 注册表提供锁外只读摘要，单独 GET API 与统一插件管理动态工具 Tab；与当前审批快照比较 ID，仅展示匹配/撤销/缺失/变化，不宣称实际运行资格。安装前检查静态目录同名冲突。daemon API 字段改为 CpuCfsQuota（Docker API 定义），保留其他准入条件。

第二十三轮：OCI 归属清理返回 removed/absent 两种证据。一次运行只提交一次 create；同 daemon 归属核对后实际移除并复查无同标签容器可终结未决记录。仅缺失观测保持未决；收据增加可选 cleanupEvidence，保存原状态、来源、容器 ID、观察时间。原证据不因重复查询丢失；仍为可信本机合作锁模型。

第二十四轮（ADR 0004）：统一目录复用 SDK 图验证，将静态状态与 managed 安装/审批摘要投影为完整目录，计算后代、传递停用影响及卸载结构范围。静态 status 保持原锁与事务恢复，其他快照锁外读取；查询不持有多注册表锁或调用 Docker。跨注册表写入前需统一协调入口、确定锁序及可恢复事务，当前未改变任何执行准入。

第二十五轮首个业务切片 ai.intelligence：独立 Manifest 与采集/报告源代码，可信本机显式采集 CLI 请求固定官方 GitHub Releases，标准静态包经现有 Supervisor 安装。HTML 在独立回环静态服务中显示，不联网/执行代码；采集尚不由 Kernel 调度。跨注册表协调沿用 ADR 0004，暂未更改生命周期写入。

第二十六轮：受限原地静态内容刷新复用 FilesystemSupervisor 单锁与严格包校验。原 activation token + 页面 SHA-256 用于乐观并发校验，完全相同 Manifest、无资源 native、单 HTML 入口内容替换；同目录原子 rename，不修改安装收据。AI 情报在锁外采集，全成功才提交；无通用升级或跨注册表写入。
