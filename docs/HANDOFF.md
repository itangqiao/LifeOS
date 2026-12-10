# LifeOS — 当前开发交接

更新：2026-12-10，第二十二轮。每轮覆盖更新；Git、PR、CI 实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实 itangqiao/LifeOS 的工作目录、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整 CI 通过后按授权推进合并。
3. 按下方有序 TodoList 继续；只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案，附 TodoList；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #14：26660c30feb447b71de0ad491728420f7401d828。
- 在途 [PR #15](https://github.com/itangqiao/LifeOS/pull/15)，分支 feat/managed-offline-tools，草稿；代码与测试检查点 a3ff3a5bfa45a6ae5a57e3aadc9640016be91347；最终 head 实时核实。
- 版本档案：[v0.1.0-dev.22](releases/v0.1.0-dev.22.md)。
- 使用远程 GitHub 提交，未读取用户本地工作区，未提交改动未知。

## 实际进度
- PR #14 CI 48576887626 全部通过并合并；107 项核心测试、实际容器主动停止、writer 清理、实际执行进程组强制中断及运行中孤儿恢复通过。
- 本轮新增受控 managed.* 独立 OCI 离线 tool 注册表（默认 .lifeos/managed-tools，LIFEOS_MANAGED_HOME 可覆盖），本机 CLI install/list/enable/run/disable/uninstall。安装要求独立持久审批和本地 digest 镜像预检，默认禁用；运行再次校验确切审批 ID 和 daemon 最小基线。Linux cgroup v2、memory/swap/PID/CPU quota 与默认 seccomp 为基线；不等于完整 daemon 安全审计。
- 生命周期使用注册表合作锁、原子安装记录和状态版本 token；活动执行期间其他注册表操作拒绝，既有独立 stop CLI 可停止运行。卸载要求停用、撤销当前授权、无 pending/uncertain 收据，删除安装登记；保留操作者预拉取的共享镜像与历史收据/撤销记录。旧实验入口拒绝 managed.*；静态安装禁止新 managed.* ID，旧静态收据仍可读。两注册表尚未统一，managed 安装新增静态目录冲突检查。
- PR #15 首次 CI 48578036455：114 项核心测试通过；OCI managed smoke 在 daemon 基线检查失败，Docker API 实际字段 CpuCfsQuota 与原代码 CPUCfsQuota 不匹配。核对 Docker API/Moby 定义（https://docs.docker.com/reference/api/engine/version-history/），修复并报告失败字段，保留所有限制条件；修复提交 9f0e295。
- 第二十二轮增加独立只读 managed snapshot、GET /api/managed-tools、插件管理「动态工具」Tab，显示启用设置与当前审批 ID 是否匹配，支持搜索刷新；安装前核查既有静态同名插件。查询不取得 managed 写锁、不调用 Docker，不暴露镜像或 token。新增 2 项核心测试（共 116 项）及 Chromium 验收；新 CI 待确认。
- 仅可信本机：首版无 parent/dependencies、service 常驻、业务资源或 Web 操作。镜像预先由操作者提供，未实施下载/镜像所有权与物理回收。uncertain 收据目前只能显式恢复为 uncertain，仍阻断 managed 生命周期，后续需安全的终结确认协议；禁止手动伪造 cleaned。正式统一动态管理仍待建设。

## 下一轮有序 TodoList
- [ ] 核实 feat/managed-offline-tools 在途 PR 最新 head 全部 CI（含 daemon 字段/真实 managed smoke），处理失败并通过后合并。
- [ ] 补齐已恢复 uncertain 收据的安全终结协议：区分实际发现并移除的容器与仅观察到不存在的容器，保留历史证据，未获充分证据不解除阻断；检查真实 Docker managed 中断恢复。
- [ ] 推进共享依赖图、父子联动、审批/停止/卸载事务和镜像资源归属；保持默认保留业务数据与独立二次删除确认，先实现可验证切片。
- [ ] 动态前端独立来源、资源和导航隔离；Kernel broker、PostgreSQL/Drizzle 归属与权限、保留/清除、升级/回滚、审计与真实任务进度。
- [ ] 首个实际业务插件（AI 情报），后续网络诊断与亲属图谱。

## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度必须来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright，避免无收益迁移。
- 公开仓库禁止个人数据、密钥和运行日志；当前仅本机可信开发。
- 每轮同步文档、版本、迁移影响、实际验收、已知问题及后续任务。

专题入口：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/UI_GUIDELINES.md、docs/adr/0003-dynamic-plugin-isolation.md。
