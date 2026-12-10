# LifeOS — 当前开发交接

更新：2026-12-10，第二十三轮。每轮覆盖更新；Git、PR、CI 实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实 itangqiao/LifeOS 的工作目录、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整 CI 通过后按授权推进合并。
3. 按下方有序 TodoList 继续；只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案，附 TodoList；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #15：928d7084c6c66b083a134ae19f214de0b8d31cd8。
- 本轮分支 feat/runtime-recovery-evidence；代码与测试检查点 995b344eef6edd9aeacb4b121532d1f152f2c2fc；最终 head 与 PR 编号实时核实。
- 版本档案：[v0.1.0-dev.23](releases/v0.1.0-dev.23.md)。
- 使用远程 GitHub 提交，未读取用户本地工作区，未提交改动未知。

## 实际进度
- PR #15 CI 48578851968 全部通过并合并，116 项核心测试、Docker daemon 基线、真实 managed 安装/启用/运行/停用/撤销/卸载登记以及动态工具 Tab/Chromium 通过。
- 第二十三轮区分实际容器移除和仅观察到不存在：每次运行使用唯一 run ID、仅提交一次 create；在同 daemon、名称/标签/完整容器 ID 归属核对、成功 rm 和复查无同标签残留后，允许将 pending/uncertain 收据终结为 cleaned。仅观察到不存在时保留未决状态；原已清理记录重复检查不回退。
- 新增可选 cleanupEvidence（来源、容器 ID、观察时间及前一状态），实际执行失败也可记录清理成功，但不虚构退出码。旧 schema 1 收据保持可读；只读 API 仅暴露清理来源，运行记录 Tab 标注恢复清理。已有证据在重复检查中保留。
- 新增 4 项核心测试（共 120 项），更新丢失创建回复测试、真实孤儿恢复/重复检查及无容器未决测试，OCI CI 增加 managed 真实执行进程强制中断后恢复、解除阻断并卸载登记；新 CI 待确认。
- 安全边界：可信本机、单次 create、合作锁及同 daemon；不证明对恶意宿主/daemon、未知外部创建的完全安全。进程崩溃后需明确确认全部执行者退出并人工核实遗留锁，创建回复丢失且从未找到容器的记录仍阻断生命周期。尚无自动遗留锁恢复、共享依赖图、常驻 service、业务资源或镜像物理回收。禁止公网/反代。

## 下一轮有序 TodoList
- [ ] 核实 feat/runtime-recovery-evidence 在途 PR 当前 head 的完整 CI（尤其 managed 实际中断恢复卸载及 120 项测试），修复失败，通过后合并。
- [ ] 统一静态/managed 插件只读目录与依赖图规划；按明确所有权和跨注册表锁顺序设计父子依赖、禁用与卸载联动，先验证无破坏的查询/计划切片。
- [ ] 共享镜像与独占运行资源的归属、安装卸载事务和镜像物理回收；默认保留业务数据，独立二次删除确认。补充安全终结的边界与故障恢复验收。
- [ ] 完整审批审计与长期归档；动态前端独立来源、资源/导航隔离，Kernel broker、PostgreSQL/Drizzle 权限及资源归属、保留/清除、升级/回滚、真实任务进度。
- [ ] 首个实际业务插件（AI 情报），后续网络诊断与亲属图谱。

## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度必须来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright，避免无收益迁移。
- 公开仓库禁止个人数据、密钥和运行日志；当前仅本机可信开发。
- 每轮同步文档、版本、迁移影响、实际验收、已知问题及后续任务。

专题入口：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/UI_GUIDELINES.md、docs/adr/0003-dynamic-plugin-isolation.md。
