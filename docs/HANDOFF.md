# LifeOS — 当前开发交接

更新：2026-12-10，第二十六轮。每轮覆盖更新；Git、PR、CI 实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实工作区、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整确定性 CI 通过后按授权推进合并；外部联网探测单独记录。
3. 按有序 TodoList 继续，只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #18：89aa1cd886f09d5ea7af2e4cbbfca8cd19a0626c。
- 本轮分支 feat/ai-intelligence-refresh；代码与测试检查点 aaa03c9b4284571cb66435a847177a9a211109da；最终 head 与 PR 编号实时核实。
- 版本档案：[v0.1.0-dev.26](releases/v0.1.0-dev.26.md)；业务插件：[AI 产品情报](../plugins/ai-intelligence/README.md)。
- 使用远程 GitHub 提交；分支更新曾两次失败，核实原提交后按原 lease 重试成功。未读取用户本地工作区或真实本地数据。

## 实际进度
- PR #18 CI 48583510683 全部通过并合并；131 项核心测试、固定 fixture 浏览器 AI 产品情报安装/启用/隔离预览/停用/卸载、真实 OCI 回归及生产构建通过。固定 fixture 并非真实联网采集。
- 第二十六轮新增受限静态内容刷新：仅已启用/实际生效的无资源 native HTML 页面、完全相同的规范化 Manifest、单一入口文件的标准包；计划包含原 activation token 与内容 SHA-256，更新时重新验证。锁内同目录原子 rename，保留安装收据、开关、依赖关系及其它文件，不变更卸载计划。属于内容更新，不是任意软件包升级。
- AI 情报 `pnpm ai:intelligence:refresh --confirm-local-refresh` 先取计划再联网，四个请求全部成功才生成并替换现有快照；失败或并发状态/内容变化保留已安装快照。刷新需重新打开或刷新浏览器页面；无自动历史、自动调度或 Web 写入口。
- 新增 5 项核心测试（共 136 项）、固定 fixture Chromium 原地刷新验证；新 CI 待确认。另增独立非阻断 intelligence-live-probe，实际运行公开 GitHub API 采集 CLI，验证包和四个请求的结果；必须查看 job/步骤日志，不能把总 CI 绿色等同于联网成功。尚未看到新探测实际结果。
- 仍为可信本机开发 CLI；仅覆盖 Codex/Gemini CLI 官方版本，暂无 ChatGPT/Gemini 网页产品源。无 fsync 断电保证，异常退出可能遗留临时文件（随插件卸载清理），无自动回滚历史；跨注册表生命周期协调未改变。

## 下一轮有序 TodoList
- [ ] 核实 feat/ai-intelligence-refresh 在途 PR 最新 head 的确定性 CI（core、application、oci-experiment）及单独 intelligence-live-probe 的实际步骤结果；修复失败，通过后合并。
- [ ] 按探测证据处理网络/源兼容；增加官方 ChatGPT/Gemini 产品更新源及结构化时间窗口，明确各源范围与失败状态。
- [ ] 建设安全的快照历史/差异与授权采集任务、真实进度；避免无意义轮询和重复更新。
- [ ] 按 ADR 0004 落实可恢复跨注册表协调、父子/依赖准入，禁止旧 CLI/Web 绕过；共享镜像引用、物理卸载、业务数据二次确认及故障注入。
- [ ] 动态前端、Kernel broker、PostgreSQL/Drizzle 归属权限、完整审批审计、升级回滚；网络诊断及亲属图谱。

## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright。
- 公开仓库禁止个人数据、密钥和运行日志；每轮同步文档、版本、兼容及真实验收。

专题：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/adr/0004-unified-plugin-catalog.md。
