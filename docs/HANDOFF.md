# LifeOS — 当前开发交接

更新：2026-12-11，第二十八轮（并行集成 I-01）。Git、PR、CI 实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md、本文件、ROADMAP、PRODUCT，再核实 main、所有在途 PR 最新 head/base/draft/CI 及各分支 docs/workstreams/。本地开发使用独立 worktree，远程使用独立分支。
2. A/B/C/D 分别负责 AI 情报、网络诊断、亲属图谱、插件引擎；仅集成窗口维护全局 ROADMAP、HANDOFF、CHANGELOG 和版本档案。禁止覆盖其他窗口成果、强推或擅自合并。
3. 仅当窗口完成模块验收、PR 非 Draft、最新 head 的 core/application/oci-experiment 均通过且依赖满足，才由集成窗口按依赖合并；联网探测单独记录。每次合并后重新核实剩余 PR 与主线。

## 主线与验收
- main 基线 8e7df50ce7c927dd27acfd0722ecf399d1648a60，PR #20 已合并；head 543af8d 的 CI 48587153412 四个 job 全部成功（core/application/oci-experiment/intelligence-live-probe）。PR #19 已合并，原有联网探测证据见 dev.27。
- 用户确认的七项排除持续有效：Gemini 产品功能、Gemini CLI 版本、Google AI Studio、OpenAI API、Google AI API 更新，数字资产中心，独立个人服务器与服务管理。保留已有代码/数据与部署、网络、安全。
- 版本档案：[v0.1.0-dev.28](releases/v0.1.0-dev.28.md)（集成检查点，非正式发布）。

## 各窗口快照（待验收，未进入 main）
| 窗口 | 分支/head（检查时） | PR/验收 |
|---|---|---|
| A | feat/chatgpt-release-notes / 9c695ac | 官方 ChatGPT 更新日志采集、报告、fixture、CI 调整；检查时未见 PR 或对应 pull_request CI，未见独立交接。 |
| B | feat/network-local-diagnostics / 00150fd | Draft #21；48590697192 core/OCI/live 成功，application 进行中；插件专属浏览器及用户本机实际探测未完成。 |
| C | feat/family-graph-snapshot / 4be006f | Draft #23；未见对应 pull_request CI；关系库真实安装、Graphviz 中文、浏览器验收待执行。 |
| D | feat/kernel-graph-preflight / 04cce65 | Draft #22；未见对应 pull_request CI；仅内部纯图预检，未接入执行入口，无公共 SDK 变更。 |

各窗口交接分别在对应分支的 docs/workstreams/network-diagnostics.md、family-graph.md、kernel.md；A 后续补交接。main 目前尚无 workstreams 目录，不从在途分支复制未完成工作。

## 冲突与依赖
- 四个分支均从上述基线出发，当前 diff 文件路径无交集；A 涉及共享 CI 和情报 fixture，后续与其他验收改动重新比较。B/C/D 仅新增独立文件；当前无共享锁文件或数据库迁移变更。
- C 使用固定 relationship.js@1.2.9 和系统 Graphviz，真实安装、许可证、可复现依赖与生成包验收待确认；任何新增运行依赖须先协调。
- 当前静态插件 A/B/C 可沿用 Manifest v1、Supervisor；D 内部预检可独立合并。优先 D（验收满足时），A/B/C 静态交付可独立排序，动态联网、数据持久化及跨注册表写操作等待公共契约。
- B/C 实际插件 ID 与规划目录映射待协调；不将占位视为已实现。锁序建议、资源归属、授权与数据保留策略由 D 设计、集成窗口审核。
- 25 条分支（含 main）初次盘点；20 个历史 PR 已合并，旧 foundation 分支有历史修复提交未直接进入 main，后续 PR #2 已包含修复方向；不删除旧分支或重放旧变更。

## 下一轮有序 TodoList
- [ ] 复核 A 提交 PR 和独立交接、B/C/D Draft 状态、每个最新 head CI；修复/验收由各窗口完成。
- [ ] 满足门槛后按依赖逐个合并，核对主线和剩余 PR；更新 CHANGELOG、ROADMAP 和下一版本档案。
- [ ] D：共享锁域、权威 revision、跨注册表事务与故障注入；公共接口提协调说明。
- [ ] A：保留范围内官方产品/会员/模型/Codex 来源、历史差异与日报通知。
- [ ] B：路由/DNS/代理证据、NextTrace/MTR、Globalping、运营商/回程、趋势与通知。
- [ ] C：真实称谓和图谱验证、带出处的泸州称谓、交互与私有数据生命周期。
- [ ] 保留 Kernel 安全、数据库、任务中心、认证、SDK/CLI、移动端、Docker Compose/1Panel、自托管、完整测试。

## 长期决策
插件 DLC、父子依赖、真实资源卸载；业务数据默认保留并二次确认清除，共享资源保留。1Panel 风格、真实进度、Next.js/TS、node:test + Playwright；公开仓库禁个人数据、密钥、运行日志。每轮记录真实验收、已知问题及兼容性。未访问用户本机；本轮仅远端集成文档，无业务代码和依赖/数据变更。
