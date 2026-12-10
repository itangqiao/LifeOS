# LifeOS — 当前开发交接

更新：2026-12-10，第十三轮。每轮覆盖更新；Git、PR、CI 的实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实 itangqiao/LifeOS 的工作目录、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支的最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整 CI 通过后按授权推进合并。
3. 按下方有序 TodoList 继续；只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案，附 TodoList；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #8：b86fc83bae38f0337cd34bd2e440429d1c66f3b6。
- 本轮分支 feat/unified-local-services；代码与测试检查点 500ccbcecc9761ed38fec2c496c99c385d711d4b，最终 head 与 PR 编号须实时核实。
- 版本档案：[v0.1.0-dev.13](releases/v0.1.0-dev.13.md)。
- 使用远程 GitHub 提交，未读取用户本地工作区，未提交改动未知。

## 实际进度
- PR #8 CI 48566954891 完整通过；64 项核心测试、CLI、HTTP、Chromium 独立页面、脚本限制、目标服务器外部图片拦截、保留/重装/清除。已合并。
- 第十三轮新增统一启动器：pnpm dev/start 同时运行 Shell 3000 和静态来源 3001，共享规范化 store；端口预检、有限启动健康检查、子进程异常联动退出、SIGINT/SIGTERM 协同停止。保留 dev:shell/start:shell/plugin:serve。
- Web 健康状态：固定本机探测、服务标记与存储路径摘要校验、1.5 秒超时、15 秒刷新，失败回退源码；这不是身份认证或存储完整性证明。新增 4 项测试（共 68 项），CI 验证统一启动、端口冲突、关闭及浏览器状态，待确认。
- 仅可信本机，禁止公网与反代。静态预览不运行插件脚本；共享静态来源并非完整不可信代码隔离。动态执行、正式认证、数据库仍未实现。

## 下一轮有序 TodoList
- [ ] 核实 feat/unified-local-services 的在途 PR 当前 head 完整 CI；修复实际失败，检查进程关闭及端口释放。
- [ ] CI 通过后合并，更新验证记录。
- [ ] 编写动态插件隔离 ADR：每插件来源、受控资源、导航、能力授权、独立进程/容器；按最小可验证纵向切片实施，禁止直接执行任意上传代码。
- [ ] PostgreSQL/Drizzle 资源所有权及权限、数据保留/清除、升级/回滚、审计与真实任务进度。
- [ ] 首个实际业务插件（AI 情报），后续网络诊断与亲属图谱。

## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度必须来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright，避免无收益迁移。
- 公开仓库禁止个人数据、密钥和运行日志；当前仅本机可信开发。
- 每轮同步文档、版本、迁移影响、实际验收、已知问题及后续任务。

专题入口：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/UI_GUIDELINES.md。
