# LifeOS — 当前开发交接

更新：2026-12-10，第十七轮。每轮覆盖更新；Git、PR、CI 实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实 itangqiao/LifeOS 的工作目录、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整 CI 通过后按授权推进合并。
3. 按下方有序 TodoList 继续；只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案，附 TodoList；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #10：7d618d0614c703a4f9e5a2288859388b9829b6e7。
- 本轮分支 feat/runtime-observability；代码与测试检查点 185d431d605c4f1bf61500e3fafab906086e9e8b；最终 head 与 PR 编号实时核实。
- 版本档案：[v0.1.0-dev.17](releases/v0.1.0-dev.17.md)。
- 使用远程 GitHub 提交，未读取用户本地工作区，未提交改动未知。

## 实际进度
- PR #10 CI 48571767694 全部通过，87 项核心测试、真实 OCI 执行、退出及清理、持久收据与显式恢复、类型/构建/Chromium 通过，已合并。
- 本轮增加原子发布初始运行收据、只读快照（执行锁存在时仍可查询）、本机 GET /api/runtime-runs 与插件管理「运行记录」Tab。只展示最近 100 条摘要，支持状态筛选/搜索/刷新；无 Docker 调用、无 daemon/镜像/日志正文暴露。状态仅为收据，锁存在不代表进程实际运行。4 项新增单测（共 91 项），HTTP/UI 与真实 Docker CI 待确认。
- CI 新增真实容器孤儿恢复 fixture：独立 writer 写 pending 并持锁，创建实际未启动测试容器，SIGKILL writer，确认遗留锁后人工模拟解除、同 daemon 所有权清理与重复核查。不是实际执行器运行中被杀的完整测试；仍保留 uncertain。
- 仅可信本机实验；没有自动孤儿回收、完整 daemon 安全基线、独立授权/撤销、正式动态安装启停/卸载或数据库联动。只读快照并非事务一致性全量查询，读取所有收据再取最近 100 条；长期分页、归档与数据量限制待建设。禁止公网和反代。

## 下一轮有序 TodoList
- [ ] 核实 feat/runtime-observability 在途 PR 当前 head 的完整 CI（core/application/oci-experiment），修复实际失败并在通过后合并。
- [ ] 补齐真实运行中断与实际隔离负向测试（非 root、网络、只读、资源限制），daemon 安全基线与审批持久化/撤销。
- [ ] 动态插件安装、启停、资源所有权及运行收据事务联动；仍禁止任意上传代码直接运行。
- [ ] 动态前端独立来源、资源及导航隔离；Kernel broker、PostgreSQL/Drizzle 归属和权限、数据保留/清除、升级/回滚、审计与真实任务进度。
- [ ] 首个实际业务插件（AI 情报），后续网络诊断与亲属图谱。

## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度必须来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright，避免无收益迁移。
- 公开仓库禁止个人数据、密钥和运行日志；当前仅本机可信开发。
- 每轮同步文档、版本、迁移影响、实际验收、已知问题及后续任务。

专题入口：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/UI_GUIDELINES.md、docs/adr/0003-dynamic-plugin-isolation.md。
