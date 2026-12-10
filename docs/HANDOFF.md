# LifeOS — 当前开发交接

更新：2026-12-10，第二十轮。每轮覆盖更新；Git、PR、CI 实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实 itangqiao/LifeOS 的工作目录、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整 CI 通过后按授权推进合并。
3. 按下方有序 TodoList 继续；只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案，附 TodoList；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #13：b9c84a205e5afa5b943262308dc3d4bc1ec30fa3。
- 本轮分支 feat/runtime-stop；代码与测试检查点 4ff4a76c8724ae1877e5f0572497d407b54e28f9；最终 head 与 PR 编号实时核实。
- 版本档案：[v0.1.0-dev.20](releases/v0.1.0-dev.20.md)。
- 使用远程 GitHub 提交，未读取用户本地工作区，未提交改动未知。

## 实际进度
- PR #13 CI 48575692013 全部通过并合并，102 项核心测试、审批摘要与 Chromium 权限 Tab、实际运行审批 ID 关联、旧收据兼容及真实 OCI 验收通过。
- 本轮新增本机显式 stop CLI：只读指定 pending 收据，不取得执行/审批锁；比对 daemon、完整容器 ID、名称和运行标签；仅对观察到 running 的容器发出 stop（2 秒优雅期），再次检查 exited/absent。执行进程持有清理和最终收据写入权。created/absent 仅返回当前观测，不构成预启动取消；不写虚假停止状态，不提供 Web 控制或撤销即停止。
- 新增 5 项核心测试（共 107 项）；OCI CI 使用官方 memcached:alpine 当前 digest 作为可信长运行测试镜像，通过实际审批和 runLocalOffline 验证主动停止、原执行进程收据与清理，以及强制终止真实执行进程组后恢复仍在运行的容器。仅隔离 CI fixture 在确认已杀死唯一 writer 后解除两把遗留锁。新 CI 待确认。
- 仍为可信本机实验；尚无 daemon 安全基线、自动遗留锁/孤儿回收、预启动取消、持续服务监督、完整授权历史或正式动态安装启停卸载。禁止公网和反代。

## 下一轮有序 TodoList
- [ ] 核实 feat/runtime-stop 在途 PR 最新 head 全部 CI（含真实 memcached 场景），处理实际失败并通过后合并。
- [ ] 建立 daemon 安全基线及动态安装准入门；设计生命周期事务与运行资源归属（安装/启用/运行/停止/卸载），保持静态插件兼容和默认拒绝。
- [ ] 将正式动态插件的依赖图、审批撤销、停止/清理与收据联动，避免误把已启用当成正在运行；先实现单个可信离线工具的最小闭环，禁止任意上传代码直接运行。
- [ ] 完整审批审计历史、长期分页归档；动态前端独立来源、资源及导航隔离；Kernel broker、PostgreSQL/Drizzle 归属及权限、保留/清除、升级/回滚、审计与真实任务进度。
- [ ] 首个实际业务插件（AI 情报），后续网络诊断与亲属图谱。

## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度必须来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright，避免无收益迁移。
- 公开仓库禁止个人数据、密钥和运行日志；当前仅本机可信开发。
- 每轮同步文档、版本、迁移影响、实际验收、已知问题及后续任务。

专题入口：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/UI_GUIDELINES.md、docs/adr/0003-dynamic-plugin-isolation.md。
