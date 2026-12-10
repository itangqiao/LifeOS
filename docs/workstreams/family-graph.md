# 窗口 C · 亲属关系图谱

2026-12-11，独立第二轮。基线 main 8e7df50（PR #20）；PR #23 Draft，分支 feat/family-graph-snapshot。上一 head 4be006f 的 push CI 48590764480：core、oci-experiment、intelligence-live-probe 成功，application 查询时运行中。当前提交及 CI 以 GitHub 为准。

## 当前交付
- 第一轮 family.graph SDK v1 静态包、私有 JSON、有界路径推导、Graphviz PNG、家族确认称谓；5 项测试。
- 第二轮新增泸州/合江方言词典 13 条及区域来源、背称标记、独立词典表和候选列。仅匹配已解析的唯一明确路径，不覆盖家族确认；尚无权威方志/实地确认，不推广到全四川。
- 增加 3 项纯函数测试及真实 relationship.js、Graphviz PNG、SDK 生命周期专用 CI workflow；依赖只在模块目录临时安装，未修改根锁文件、Foundation workflow、Kernel/SDK 及全局文档。
- npm 页面核实 relationship.js 1.2.9 MIT；当前容器 npm DNS 仍报 EAI_AGAIN。真实集成测试、当前 head 全量 CI、浏览器及中文视觉验收待核实。Family Tree CN 页面仍无法访问；保留 1Panel 紧凑表格布局。

## 下一轮 TodoList
1. 核实 PR #23 最新 Foundation 和 Family graph integration 工作流；修复失败，浏览器验收安装图谱及中文可读性。
2. 扩充地方资料及家族确认规则，完善排行、歧义、姻亲与双向查询。
3. 增加视角切换和私有数据编辑；协调独立动态前端、数据归属、权限、备份与生命周期。
4. 在隔离运行契约可用后增加交互式缩放、搜索、分支折叠、移动端验收。

预计剩余 3–5 轮，取决于插件引擎窗口；不合并 main、不启用自动合并。全局文档由集成窗口维护。
