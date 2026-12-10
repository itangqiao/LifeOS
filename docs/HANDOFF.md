# LifeOS — 当前开发交接

更新：2026-12-10，第二十四轮。每轮覆盖更新；Git、PR、CI 实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实 itangqiao/LifeOS 的工作目录、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整 CI 通过后按授权推进合并。
3. 按下方有序 TodoList 继续；只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案，附 TodoList；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #16：f4f86b054b0131b8423786cc18b7218beeee4ff0。
- 本轮分支 feat/unified-plugin-catalog；代码与测试检查点 0cec002320796f3bad76a8e0f59713b7a6b5132a；最终 head 与 PR 编号实时核实。
- 版本档案：[v0.1.0-dev.24](releases/v0.1.0-dev.24.md)；决策：[ADR 0004](adr/0004-unified-plugin-catalog.md)。
- 使用远程 GitHub 提交，未读取用户本地工作区，未提交改动未知。

## 实际进度
- PR #16 CI 48581067211 全部通过并合并，120 项核心测试、真实 managed 中断恢复后卸载、容器删除证据及重复恢复、生产构建与 Chromium 已验证。
- 第二十四轮新增统一安装目录、GET /api/plugin-catalog 和插件管理「统一目录」Tab。复用 SDK validateManifestSet 验证完整静态/managed 安装声明，展示来源、版本、期望开关、静态实际生效、managed 审批 ID 匹配、父子及直接依赖/反向依赖；支持过滤、搜索和详情。
- 依赖影响预览按拓扑顺序计算后代、传递停用影响、逆拓扑卸载范围及直接外部依赖阻塞。只表示声明的结构影响，不可作为执行令牌或权限证明。目录仅含实际安装记录，不含规划占位模块；超过 200 项完整图报错，避免静默截断。
- 查询依次使用既有 static status（取得静态锁并执行正常事务恢复）及 managed/approval 锁外快照，不跨注册表持锁，不调用 Docker；不是跨注册表事务一致读。新增 5 项核心测试（共 125 项）及 Chromium 混合目录/筛选/影响详情验收，待新 CI。
- 当前 managed 仍限独立工具，跨注册表依赖安装与启停卸载尚未开放。仅可信本机；未决缺失记录仍阻断、遗留锁人工处理；共享镜像及历史审计保留。

## 下一轮有序 TodoList
- [ ] 核实 feat/unified-plugin-catalog 在途 PR 最新 head 的完整 CI，修复失败并通过后合并。
- [ ] 按 ADR 0004 设计可恢复协调入口与锁顺序，验证动态父子/依赖准入、实际生效、停用联动与卸载阻塞；保留子模块期望开关。禁止旧 CLI/Web 绕过。
- [ ] 资源归属、共享镜像引用、物理卸载事务与业务数据二次确认；补充故障注入与崩溃恢复。只开启有明确证据的安全切片。
- [ ] 尽早完成首个实际业务插件的可用纵向切片（AI 情报）；随后动态前端、Kernel broker、PostgreSQL/Drizzle 归属权限、完整审批审计、升级回滚及真实任务进度；网络诊断与亲属图谱。
 
## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度必须来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright，避免无收益迁移。
- 公开仓库禁止个人数据、密钥和运行日志；当前仅本机可信开发。
- 每轮同步文档、版本、迁移影响、实际验收、已知问题及后续任务。

专题入口：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/UI_GUIDELINES.md、docs/adr/0004-unified-plugin-catalog.md。
