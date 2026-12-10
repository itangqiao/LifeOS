# 窗口 C · 亲属关系图谱

2026-12-11，独立第一轮。基线 main 8e7df50（PR #20），已阅读 AGENTS、ROADMAP、PRODUCT、HANDOFF、PLUGIN_SPEC、ARCHITECTURE、UI_GUIDELINES。窗口 A feat/chatgpt-release-notes、窗口 B feat/network-local-diagnostics 已存在；本窗口仅 feat/family-graph-snapshot。核实 open PR 查询时未返回结果；实时状态以 GitHub 为准。

## 交付
- family.graph Manifest、私有 JSON 输入及有界验证、明确亲子/配偶连线、中心视角最短路径与 relationship.js 适配、人工家族称谓字段。
- Graphviz dot PNG 图谱、紧凑称谓表格、SDK v1 静态安装包生成、虚构示例、5 项 node:test。
- 不修改共享 Kernel/SDK、依赖锁、全局文档、其他窗口代码；资源为空，数据保留在独立私有输入文件，安装内仅派生快照。未触及七项排除业务。
- 第三方直接版本 relationship.js@1.2.9（MIT），系统 Graphviz（EPL）；不放宽 CSP，不执行上传脚本。
- Family Tree CN 指定网页未成功访问；暂使用 1Panel 紧凑布局。泸州称谓仅家族确认字段，不宣称已完成当地词典。

## 验收与阻塞
本轮通过远程 GitHub 提交；本机容器 Node 22.16、Graphviz 2.42.4 可用，但 GitHub/npm DNS 失败，无法拉取仓库/实际安装关系库。完整 CI、类型检查、构建、真实生成包及浏览器验收待实际运行；禁止将未运行测试标为通过。

## 下一轮 TodoList
1. 确认当前 PR CI；修复类型、测试、构建问题。
2. 对固定关系库执行真实称谓样例（父系、母系、配偶、兄弟姐妹、未知和歧义）；核查 Graphviz 中文渲染、数据包安装/卸载/重装。
3. 调研可核实泸州称谓来源，加入带出处与人工覆盖规则的方言词典。
4. 设计编辑、双人查询、视角和家谱交互；与集成窗口协调动态前端及私有数据生命周期。
预计后续 4–6 个开发轮次；交互和持久化受 Kernel 能力影响。全局 ROADMAP/HANDOFF/CHANGELOG 由集成窗口更新。
