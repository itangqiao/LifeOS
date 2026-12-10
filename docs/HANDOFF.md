# LifeOS — 当前开发交接

更新：2026-12-10，第十九轮。每轮覆盖更新；Git、PR、CI 实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实 itangqiao/LifeOS 的工作目录、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整 CI 通过后按授权推进合并。
3. 按下方有序 TodoList 继续；只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案，附 TodoList；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #12：53737902628f1f7085254d6df0c97065f8643ac7。
- 本轮分支 feat/approval-observability；代码与测试检查点 e4ffdd590348071dfb30ea9e2eecdbb43dbc772c；最终 head 与 PR 编号实时核实。
- 版本档案：[v0.1.0-dev.19](releases/v0.1.0-dev.19.md)。
- 使用远程 GitHub 提交，未读取用户本地工作区，未提交改动未知。

## 实际进度
- PR #12 CI 48574714895 全部通过并合并，96 项核心测试、审批批准/运行/撤销/拒绝复跑及独立 BusyBox 容器内 UID/GID、capabilities、NoNewPrivs、路由、socket、只读根与临时空间检查已验证。独立策略 fixture 不是完整 adapter 隔离证明。
- 本轮增加审批只读快照（不获取/创建写锁）、GET /api/runtime-approvals、权限审批 Tab、状态筛选/搜索/刷新，最多展示最近更新的 100 条摘要；不暴露镜像及 Manifest 摘要，不开放 Web 写操作。
- 新运行收据记录实际准入审批 ID，历史 schema 1 无该字段的记录兼容读取；不将当前审批状态套用到历史运行。退出码仅在真实容器退出状态核对成功后持久化。6 项新增核心测试（共 102 项），真实 OCI 审批关联及 Chromium 权限 Tab 验收待新 CI。
- 审批记录仍仅保留每插件最新状态，历史审批 ID 可能无对应当前记录；查询全量扫描后截取 100 条，非跨记录事务快照。当前只读展示，不提供运行中撤销/停止；仍为可信本机实验，禁止公网与反代。

## 下一轮有序 TodoList
- [ ] 核实 feat/approval-observability 在途 PR 最新 head 全部 CI，处理失败并通过后合并。
- [ ] 完成真实执行中断恢复、daemon 安全基线与明确停止机制；区分已准入、执行中、清理及未知状态，不把撤销等同于停止。
- [ ] 建立正式动态插件安装、启停、依赖图、资源所有权及运行收据事务联动；仍禁止任意上传代码直接运行。
- [ ] 完整审批审计历史、长期查询/分页归档；动态前端独立来源、资源及导航隔离；Kernel broker、PostgreSQL/Drizzle 归属与权限、保留/清除、升级/回滚、审计与真实任务进度。
- [ ] 首个实际业务插件（AI 情报），后续网络诊断与亲属图谱。

## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度必须来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright，避免无收益迁移。
- 公开仓库禁止个人数据、密钥和运行日志；当前仅本机可信开发。
- 每轮同步文档、版本、迁移影响、实际验收、已知问题及后续任务。

专题入口：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/UI_GUIDELINES.md、docs/adr/0003-dynamic-plugin-isolation.md。
