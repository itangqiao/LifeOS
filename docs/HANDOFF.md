# LifeOS — 当前开发交接

更新：2026-12-10，第十四轮。每轮覆盖更新；Git、PR、CI 的实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实 itangqiao/LifeOS 的工作目录、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支的最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整 CI 通过后按授权推进合并。
3. 按下方有序 TodoList 继续；只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案，附 TodoList；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #8：b86fc83bae38f0337cd34bd2e440429d1c66f3b6。
- 在途 [PR #9](https://github.com/itangqiao/LifeOS/pull/9)，分支 feat/unified-local-services，草稿。
- 第十四轮代码检查点 84a609d7f64477ed1fdfa12718947aca8bebeabf；最终 head 以实时 PR 为准。
- 版本档案：[v0.1.0-dev.14](releases/v0.1.0-dev.14.md)。
- 使用远程 GitHub 提交，未读取用户本地工作区，未提交改动未知。

## 实际进度
- PR #8 CI 48566954891 完整通过；64 项核心测试、CLI、HTTP、Chromium 独立页面、脚本限制、实际网络资源阻断、保留/重装/清除，已合并。
- PR #9 首次 CI 48568445192：68 项核心测试、CLI、frozen install 通过；类型检查因 tests/plugin-service-health.test.ts 的 HeadersInit 推断失败，生产构建和浏览器未执行。修复 9c2c483：显式 HeadersInit[]。
- 本轮新增 ADR 0003 与 runtime-policy.ts：offline-tool-v1 容器参数计划，操作者独立批准精确 ID/version 与镜像 digest，默认禁止网络、主机挂载、Kernel capability 和业务资源，固定非 root、只读、CPU/内存/PID 等限制。5 项新增核心测试（共 73 项）待 CI。没有 Docker 执行器、镜像预检、授权存储或实际容器运行；文件 Supervisor 继续拒绝动态插件安装。
- 统一启动/健康监控在 PR #9 等待完整 CI；健康摘要仅配置匹配。仅可信本机，禁止公网与反代。

## 下一轮有序 TodoList
- [ ] 核实 PR #9 最新 head 完整 CI；修复实际失败，检查统一启动、端口冲突、协同关闭及浏览器。
- [ ] CI 通过后合并，更新验证记录。
- [ ] 按 ADR 0003 实现明确受控的 OCI adapter 及镜像预检、审批持久化、超时/停止/日志限额与孤儿清理；先用可信测试镜像验证最小 offline-tool 生命周期，禁止任意上传代码直接运行。
- [ ] 动态前端独立来源、资源与导航隔离；Kernel 能力 broker、PostgreSQL/Drizzle 归属和权限、保留/清除、升级/回滚、审计与真实任务进度。
- [ ] 首个实际业务插件（AI 情报），后续网络诊断与亲属图谱。

## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度必须来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright，避免无收益迁移。
- 公开仓库禁止个人数据、密钥和运行日志；当前仅本机可信开发。
- 每轮同步文档、版本、迁移影响、实际验收、已知问题及后续任务。

专题入口：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/UI_GUIDELINES.md、docs/adr/0003-dynamic-plugin-isolation.md。
