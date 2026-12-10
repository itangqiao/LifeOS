# 窗口 A — AI 情报中心

## 范围与协作约定
仅负责 AI 情报业务插件；遵循 PRODUCT.md 明确排除项。Gemini CLI 原采集代码及数据保留兼容，不增加 Gemini/Google/API 更新任务。全局 ROADMAP、HANDOFF、CHANGELOG、发布档案及合并由集成窗口维护。
 
## A-01 ChatGPT 官方产品公告（承接第二十八轮）
- 基准 main：8e7df50ce7c927dd27acfd0722ecf399d1648a60（PR #20 已合并）。
- 分支：feat/chatgpt-release-notes；原代码及测试检查点 9c695ace6e4a680caa897b21de32849292511b8b。此次修复与文档提交后，以 PR 实时 head 为准。
- 新增官方 Help Center release notes 采集：固定 URL、超时、8 MiB 限制、拒绝重定向、日期校验、最近 14 个日历日、最多 40 条标题。保留日期精度、来源与异常状态，不声称覆盖完整公告正文或精确发布时间。
- 五请求合并采集，原地刷新失败保留旧快照。既有 CLI 兼容源与历史实现不删除；当前兼容源仍参与刷新成功门槛。
- 新增六项核心测试（预计总计 144），扩展浏览器 fixture 刷新检查。
- 检查点 9c695ac 的 push CI 48588484539：core、oci-experiment、intelligence-live-probe 通过；真实官方 ChatGPT 采集状态 ok。application typecheck 失败 TS2339（刷新成功后已排除 error 分支），本提交修复；最终 head 全部确定性 CI 与真实联网探测待复验。
- 未访问用户本机，不自动部署或合并。日期分组解析采用窄 HTML 标题适配，结构变化可能导致失败，暂不解析正文、适用套餐/地区或链接级证据。

## 集成协调
- 并行约定生效前已经修改公共 .github/workflows/ci.yml（真实探测从四请求更新为五请求）与 scripts/plugin-browser-smoke.mjs（增加 AI 情报 fixture 标题与刷新验收）。
- 这些公共变更请集成窗口与 B/C/D 的修改组合，禁止整文件覆盖；保留所有独立 smoke 和 job，重新运行完整 CI。后续 A 窗口不自行修改全局 CI、依赖锁、全局导航、ROADMAP、HANDOFF 或 CHANGELOG。
- 本分支不需要新依赖、不改变 SDK、数据库、公共运行接口或插件 Manifest；与其他业务插件可独立合并。

## 有序 TodoList（按轮次估算，非交付承诺）
- [ ] A-01 最终 CI、独立联网 probe 及集成窗口验收。
- [ ] A-02 ChatGPT 订阅权益/价格/额度的官方证据采集与变化对比（2–3 轮）。
- [ ] A-03 Codex 功能与 OpenAI 模型发布/能力索引（1–2 轮）。
- [ ] A-04 历史快照、去重与差异检测，保留日期精度及来源状态（2–3 轮）。
- [ ] A-05 每日采集调度、失败重试、真实进度与重要更新通知（3–5 轮；依赖 D 的授权网络任务/调度契约）。
- [ ] A-06 独立业务页体验、集成验收及使用文档（1–2 轮）。
预计 A 线剩余约 9–15 个开发轮次；按实际 CI、依赖、用户验收与范围变化重新估算，不代表实际日历交付日期。
