# LifeOS — 当前开发交接

更新：2026-12-10，第二十七轮（用户确认范围调整）。每轮覆盖更新；Git、PR、CI 实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实工作区、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整确定性 CI 通过后按授权推进合并；外部联网探测单独记录。
3. 按有序 TodoList 继续，只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #19：a21240363924c37183beabe1abc9d43fa42efdee。
- 本轮分支 feat/roadmap-scope-refinement；最终 head、PR 编号与 CI 实时核实。
- 版本档案：[v0.1.0-dev.27](releases/v0.1.0-dev.27.md)；业务插件：[AI 产品情报](../plugins/ai-intelligence/README.md)。
- 使用远程 GitHub 提交；分支更新曾两次失败，核实原提交后按原 lease 重试成功。未读取用户本地工作区或真实本地数据。

## 实际进度
- PR #19 CI 48585565176 四个 job 全部通过并合并；136 项核心测试、原地刷新、Chromium 与真实 OCI 回归均通过；独立 intelligence-live-probe 步骤成功，Codex/Gemini CLI 四个真实请求全部返回 ok。
- 用户于 2026-12-10 确认删除七项后续开发任务：Gemini 产品功能更新、Gemini CLI 版本更新、Google AI Studio 更新、OpenAI API 更新、Google AI API 更新、数字资产中心、个人服务器与服务管理（独立业务插件）。此为长期范围约束，禁止自行重新加入。
- 保留 ChatGPT 产品/订阅权益价格额度、Codex、OpenAI 模型发布与能力、每日情报、历史差异、重要通知；完整网络诊断、亲属图谱及全部未取消的插件基座/安全/部署/开发体验任务。
- 规划模块目录移除 intel.google 和 assets 占位；intel 描述收敛到保留产品。保留已有代码、实际安装、旧登记及历史数据，不修改采集器当前行为；原有 Gemini CLI 代码/测试保留兼容。新增 2 项核心测试（预计共 138 项，待 CI），检查剩余图与旧状态保留。
- 仍未访问用户本机；范围调整无数据迁移、无主动删除持久化记录。历史版本档案不重写。新 CI 待确认。

## 下一轮有序 TodoList
- [ ] 核实 feat/roadmap-scope-refinement 在途 PR 的确定性 CI（core、application、oci-experiment），单独核实 intelligence-live-probe；通过后合并。
- [ ] AI 情报：扩充 ChatGPT 官方产品、会员权益/价格/额度、Codex 功能与版本、OpenAI 模型发布与能力来源；按用户确认范围限制新增源。
- [ ] 情报历史/变化对比、授权自动日报与重要通知；真实任务进度和来源失败处理。
- [ ] 网络诊断中心：本机/DNS/IPv4/IPv6、代理、路由、运营商、全球探针、目标/回程、历史趋势与异常检测。
- [ ] 亲属关系图谱：四川/泸州称谓和关系连线。
- [ ] 按 ADR 0004 完善跨注册表协调、父子依赖、动态前端/常驻服务、镜像及资源归属、业务数据保留/二次确认、升级回滚、权限/审计、异常恢复与遗留锁、Kernel broker、数据库与任务中心、认证安全。
- [ ] SDK/CLI、开发者文档/示范插件、UI 组件、移动端、Docker Compose/1Panel 自托管与持续测试。

## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright。
- 公开仓库禁止个人数据、密钥和运行日志；每轮同步文档、版本、兼容及真实验收。

专题：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/adr/0004-unified-plugin-catalog.md。
