# LifeOS — 当前开发交接

更新：2026-12-10，第十五轮。每轮覆盖更新；Git、PR、CI 实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实 itangqiao/LifeOS 的工作目录、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整 CI 通过后按授权推进合并。
3. 按下方有序 TodoList 继续；只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案，附 TodoList；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #9：803bb771c994d59f6482a02921f100fecec7f99f。
- 本轮分支 feat/offline-oci-adapter；代码与测试检查点 a1ca0822400caf4070659b243c36ae1797866be9；最终 head 和 PR 编号实时核实。
- 版本档案：[v0.1.0-dev.15](releases/v0.1.0-dev.15.md)。
- 使用远程 GitHub 提交，未读取用户本地工作区，未提交改动未知。

## 实际进度
- PR #9 CI 48569284462 完整通过：73 项核心测试、CLI、类型、构建、统一启动、端口冲突、健康检查、协同关闭与 Chromium 生命周期；OCI 纯函数计划通过。已合并。
- 本轮新增仅本机操作者主动调用的 OCI 实验执行器：审批绑定精确 ID/version/镜像 digest，固定 Unix socket、隔离 CLI 配置、镜像预检（Linux/amd64 或 arm64、拒绝声明 VOLUME、比对 digest），使用已解析镜像 ID 创建容器，检查实际配置后启动，限时/64 KiB 输出、退出状态校验、按随机 run 标签核对所有权并删除、复查残留。新增 8 项单测（共 81 项）及独立真实容器 CI job；待 CI。
- 新 CLI 仅实验，不接入插件安装、启停、Web 或上传包执行。独立 OCI job 从官方 hello-world 测试镜像提取当前 digest 后审批运行；镜像选择仅 CI 测试，非生产信任机制。
- 不支持用户任意 Docker 参数、网络、持久化数据或 Kernel capability。尚未做 daemon/rootless 安全基线、镜像签名、审批持久化、跨进程持久运行日志、进程崩溃后的孤儿清理和事务联动；超时后 Docker daemon 可能仍处理创建请求，不能保证无迟到孤儿。仅可信本机，禁止公网及反代。

## 下一轮有序 TodoList
- [ ] 核实 feat/offline-oci-adapter 在途 PR 当前 head CI（含 oci-experiment）；修复真实 Docker 配置兼容性及验收失败。
- [ ] 完整 CI 通过后合并，更新验证记录。
- [ ] 持久化审批/运行收据、daemon 安全预检、超时/停止/孤儿恢复与实际安全负向测试（非 root、无网络、只读、资源限制）；将动态启停与资源所有权事务安全联动。先保持实验接口，不直接执行任意上传代码。
- [ ] 动态前端独立来源、资源与导航隔离；Kernel broker、PostgreSQL/Drizzle 权限及归属、保留/清除、升级/回滚、审计及真实任务进度。
- [ ] 首个实际业务插件（AI 情报），后续网络诊断与亲属图谱。

## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度必须来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright，避免无收益迁移。
- 公开仓库禁止个人数据、密钥和运行日志；当前仅本机可信开发。
- 每轮同步文档、版本、迁移影响、实际验收、已知问题及后续任务。

专题入口：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/UI_GUIDELINES.md、docs/adr/0003-dynamic-plugin-isolation.md。
