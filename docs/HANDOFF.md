# LifeOS — 当前开发交接

更新：2026-12-11，第二十九轮（I-02）。Git、PR、CI 实际结果优先于本快照。

## 快速恢复
读 AGENTS、ROADMAP、PRODUCT、本文件；核实 main、在途 PR 最新 head/base/draft/CI 与各分支 docs/workstreams/。A/B/C/D 分别负责 AI 情报、网络诊断、亲属图谱、插件引擎；使用独立分支/worktree。集成窗口独占全局文档，逐个合并完成模块验收、非 Draft 且最新 head 确定性 CI 通过、依赖满足的 PR。外部联网单列，合并后重新核实主线。禁止覆盖其他窗口或强推。

## 主线
- main 检查点 aad37dcdcfef245a9c9cc8f0e2d8327dbacd708d：#22 合并 748cffe，#24 合并 aad37dc。#22 的 head 04cce65，CI 48591100122 四 job 成功，核心 144/144，新增六项测试；集成审查确认仅内部图预检、无未决 review thread，转 Ready 后按固定 head 合并。#24 文档 CI 48591182040 成功，确定性 job 完成；合并后主线 push CI 48591674313 查询时 pending，待核实。
- #20 已合并，CI 48587153412 全通过。七项业务排除继续有效（见 PRODUCT）；保留已有兼容实现、数据和必要部署、安全能力。
- 版本档案 dev.28 已入主线；本轮 [dev.29](releases/v0.1.0-dev.29.md) 为开发检查点，非正式发布。

## 窗口快照
| 窗口 | 当前 head / PR | 实际进度与阻塞 |
|---|---|---|
| A | b6414c5 / Draft #25 | 官方 ChatGPT 更新日志 14 日标题、刷新与 fixture；旧 CI 48588484539 application TS2339，已修复；最新 CI 48591603564 运行中；已补交接。 |
| B | 00150fd / Draft #21 | CI 48590697192 四 job 全通过；本机网卡/DNS/双栈 TLS/loopback 代理，专项浏览器与用户本机真实环境待验证。 |
| C | a6170cc / Draft #23 | 新增泸州/合江 13 条候选称谓、3 项测试及专用真实依赖 workflow；旧 head CI 通过，最新 48591516037、48591516013 运行中；真实库、Graphviz 中文、浏览器待验。 |
| D | 04cce65 / #22 已合并 | 内部跨注册表图预检、版本绑定，未接生产写入口；下一轮统一锁域、权威 revision 与事务。 |

交接：各分支 docs/workstreams/intelligence.md、network-diagnostics.md、family-graph.md；main 已有 kernel.md。以最新分支为准。

## 冲突与依赖
- 最新 A/B/C diff 路径无交集；A 修改 Foundation workflow 和共享 browser smoke，C 新增独立 family-graph.yml，B 当前无共享文件变更。无根锁文件、数据库迁移或 SDK 变更。合并后均需重新核查最新 main/CI。
- C 固定 relationship.js@1.2.9、系统 Graphviz，需完成真实依赖与中文图谱验收；地方称谓为待确认候选。A 兼容采集源仍参与刷新门槛，后续协调独立来源失败策略。
- B/C 实际 ID 与规划目录映射待协调。静态插件可独立交付；动态联网、编辑、持久化和资源归属依赖 D 公共契约。保持历史分支及独立成果。

## 下一轮 TodoList
- [ ] 核实 main CI 48591674313 与本轮文档 PR CI，合并本轮全局文档。
- [ ] A #25 最终 CI/真实联网及共享 CI 增量核查，保持兼容源与七项排除边界。
- [ ] B #21 补专项 Chromium、真实本机诊断另行记录，完成模块验收后退出 Draft。
- [ ] C #23 核实最新 Foundation + Family graph integration，补真实中文图谱与浏览器验收。
- [ ] D 以最新 main 启动独立下一切片，设计统一锁域、权威状态与并发/故障注入测试。
- [ ] 按依赖逐个合并，复验主线；协调插件 ID、授权任务、数据保留及迁移。
- [ ] 继续保留业务任务、Kernel 安全、数据库、任务中心、认证、SDK/CLI、移动端、Docker Compose/1Panel、自托管及持续测试。

## 长期决策
插件 DLC、父子依赖、实际资源卸载；业务数据默认保留，二次确认清除，保留共享资源。1Panel 风格、真实进度、Next.js/TS、node:test + Playwright。公开仓库禁止个人数据、密钥、运行日志。未访问用户本机；本轮远端审查、合并与文档，未执行本地测试。
