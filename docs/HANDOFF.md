# LifeOS — 当前开发交接

更新：2026-12-10，第十二轮。此文件每轮覆盖更新，是当前任务的恢复入口；历史见 CHANGELOG、docs/releases/ 和 ADR。Git/PR/CI 的实时结果优先于本记录中的快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；确认仓库 itangqiao/LifeOS、工作目录、git status、当前分支与 HEAD。核实远端 main、所有在途 PR 的 head/base/draft/CI；存在未合并分支时优先读该分支的 HANDOFF，保留其他人和用户的未提交改动。
2. 先解决未完成的验证与合并阻塞。只在当前 head 完整 CI 通过后按授权推进合并；避免旧提交提前合并。不重复已完成工作。
3. 按下方有序 TodoList 继续实现；只读取相关专题文档和最新版本档案。
4. 每轮完成或受阻均更新本文件、受影响文档、CHANGELOG、ROADMAP 及版本档案；代码与交接一起提交。报告已提交、已验证、待验证及实际阻塞。聊天末尾附 TodoList。

## 当前检查点
- main 已合并 PR #7：ac7f491217d9be7ad618031bdf47f4984bf9e4b9。
- 在途 [PR #8](https://github.com/itangqiao/LifeOS/pull/8)，草稿，分支 feat/plugin-static-origin。
- 本轮代码检查点 4b2549e926c2bb41432df6b4261d20249c0e50e7（CSP 浏览器证据修正）；当前交接提交的 SHA 以 git rev-parse HEAD / PR head 为准。
- 本轮版本档案：[v0.1.0-dev.12](releases/v0.1.0-dev.12.md)。
- 本轮使用 GitHub 远程提交；未访问用户本地工作区，本地未提交改动未知。新 Agent 不应假定工作区干净。

## 实际进度与验证
- PR #7 完整 CI 48564578423 通过：61 项核心测试、CLI、类型、生产构建、HTTP、Chromium 安装/启停/保留/重装/二次确认清除。
- PR #8 初次 CI 48565763711：64 项核心测试、CLI、类型、生产构建、浏览器安装、Web 生命周期通过；Chromium 在外部资源 request 事件计数断言失败（1 vs 0）。尚不能据此断定真实网络泄漏或拦截成功。
- 本轮改用独立临时目标服务器（3002）计数、正向对照及图片加载结果，复验 CSP 外部资源阻断；修复已提交，完整 CI 待核实。
- 当前静态预览服务 127.0.0.1:3001，主工作台 3000，显式 pnpm plugin:serve。安装/启停/卸载复用文件 Supervisor；只支持可信本机静态 HTML、内联样式、data 图片。动态执行、完整导航约束、正式认证、数据库未实现。禁止公网和反代。

## 下一轮有序 TodoList
- [ ] 读取 PR #8 最新 head CI，定位并修复实际失败；确认目标探针没有接收到 CSP 拦截的子资源请求。
- [ ] PR #8 完整 CI 通过后转为 ready 并合并；更新已验证记录。
- [ ] 统一本机服务启动、停止与健康状态，明确端口占用、共享 store、错误提示；保留独立 CLI 和源码预览。
- [ ] 明确动态插件运行隔离 ADR（每插件来源、资源访问、导航、能力授权、服务进程/容器），按最小可验收纵向切片实施；不直接执行任意上传代码。
- [ ] PostgreSQL/Drizzle 专属资源与权限、卸载数据二次确认、升级/回滚；逐步完善审计与真实任务进度。
- [ ] 首个实际业务插件（优先 AI 情报，后续网络诊断），兼顾既定路线图。

## 必须延续的决策
- 独立模块如 DLC：父子关系、依赖与独立开关；物理卸载清理专属程序/运行资源，业务数据默认保留，二次明确确认才清除；共享资源保留。
- 1Panel 风格管理界面，表格、Tab、统一操作反馈和骨架屏；可视化进度须来自实际事件。
- Next.js App Router + TypeScript；优先成熟方案，保持 node:test + Playwright，不为迁移测试框架消耗开发时间。
- 公开仓库严禁真实个人数据、密钥和运行日志；当前仅可信回环开发。
- 每轮实际验证、版本与迁移影响、已知问题、后续任务必须同步文档。遇到工具/环境限制如实记录，不虚构完成。

专题入口：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/UI_GUIDELINES.md。
