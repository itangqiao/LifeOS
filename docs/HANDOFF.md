# LifeOS — 当前开发交接

更新：2026-12-10，第十八轮。每轮覆盖更新；Git、PR、CI 实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实 itangqiao/LifeOS 的工作目录、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整 CI 通过后按授权推进合并。
3. 按下方有序 TodoList 继续；只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案，附 TodoList；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #11：c3be4694fb268e8f13f11bd2bd3b905b933c5f09。
- 本轮分支 feat/runtime-approvals；代码与测试检查点 6952a5b45f639f2993fc422a75637dd15524c456；最终 head 与 PR 编号实时核实。
- 版本档案：[v0.1.0-dev.18](releases/v0.1.0-dev.18.md)。
- 使用远程 GitHub 提交，未读取用户本地工作区，未提交改动未知。

## 实际进度
- PR #11 CI 48572965491 全部通过并合并，91 项核心测试、Chromium 运行记录筛选搜索、真实 Docker 未启动孤儿恢复 fixture 已验证。尚未验证实际执行中断。
- 本轮新增独立私有审批存储 .lifeos/runtime-approvals（LIFEOS_APPROVAL_HOME 可覆盖），审批绑定精确 ID/version、镜像 digest、规范化 Manifest SHA-256、配置及审批 ID。已批准记录必须先撤销才能替换；撤销后拒绝新运行，重新批准生成新审批 ID。整个实验持有审批合作锁，忙时拒绝撤销；不承诺立即停止活动容器。
- 实验 CLI 新增 approve/approvals/revoke，原 runLocalOffline 在进入 Docker 前要求持久化匹配审批；旧版仅提供本地审批 JSON 的调用需先显式批准。低层 executeOffline 仍是内部测试/adapter 函数；无 Web 执行权限。5 项新增单测（共 96 项）。
- OCI job 扩展真实 hello-world 持久批准→运行→撤销→拒绝复跑；新增可信 BusyBox 容器内 UID/GID、有效 capabilities、NoNewPrivs、路由表、Docker socket、只读根及临时目录检查。该 fixture 直接使用运行计划并追加固定测试命令，非正式 adapter 的全部安全验收。新 CI 待确认。
- 仅可信本机；尚无 daemon 安全基线、签名、实时运行中断、完整授权审计历史、审批与运行收据 ID 关联、正式动态安装/启停/卸载。审批锁遗留需人工确认；禁止公网与反代。

## 下一轮有序 TodoList
- [ ] 核实 feat/runtime-approvals 在途 PR 当前 head 全部 CI，处理失败并在通过后合并。
- [ ] 完成真实执行中断、daemon 安全基线与审批 ID/运行收据关联；完善权限状态只读可视化，撤销阻止未来调度，明确活动运行停止机制。
- [ ] 动态插件安装、启停、依赖图、资源所有权及运行收据事务联动；保持受控镜像审批，禁止任意上传代码直接运行。
- [ ] 动态前端独立来源、资源及导航隔离；Kernel broker、PostgreSQL/Drizzle 归属和权限、保留/清除、升级/回滚、审计与真实任务进度。
- [ ] 首个实际业务插件（AI 情报），后续网络诊断与亲属图谱。

## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度必须来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright，避免无收益迁移。
- 公开仓库禁止个人数据、密钥和运行日志；当前仅本机可信开发。
- 每轮同步文档、版本、迁移影响、实际验收、已知问题及后续任务。

专题入口：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/UI_GUIDELINES.md、docs/adr/0003-dynamic-plugin-isolation.md。
