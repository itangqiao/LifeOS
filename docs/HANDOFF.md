# LifeOS — 当前开发交接

更新：2026-12-10，第二十五轮。每轮覆盖更新；Git、PR、CI 实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实工作区、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整 CI 通过后按授权推进合并。
3. 按有序 TodoList 继续，只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #17：49d369acf5827aaf9bbf1a98d884fce616615d5a。
- 本轮分支 feat/ai-release-intelligence；代码与测试检查点 ee17feba0c35e560c1c6d882c3949b425dfeb4e6；最终 head 与 PR 编号实时核实。
- 版本档案：[v0.1.0-dev.25](releases/v0.1.0-dev.25.md)；业务插件：[AI 产品情报](../plugins/ai-intelligence/README.md)。
- 远程 GitHub 提交，未读取用户本地工作区或真实本地数据。

## 实际进度
- PR #17 CI 48582320030 全部通过并合并，125 项核心测试、统一目录和依赖影响预览、Chromium、真实 OCI 回归及生产构建通过。
- 第二十五轮优先交付首个业务插件切片 ai.intelligence：官方 Codex 与 Gemini CLI GitHub Releases，独立源代码与 Manifest，可信本机显式采集命令 pnpm ai:intelligence <output.lifeos-plugin>，输出标准静态包；通过既有安装、启停、隔离 HTML 预览及物理卸载流程使用。
- 固定 4 个 API 请求（各项目 latest 与最近 10 条），12 秒单请求超时、4 MiB 响应限额、禁止重定向，发布元数据和官方 URL 校验，去重/排序、正式版与预发布区分。报告展示北京时间、最近 10 条中过去 24 小时的发布、有限说明节选与复制核查的来源地址；部分失败明确标示，全部失败拒绝生成，输出文件拒绝覆盖。HTML 转义，无脚本或外链加载。
- 新增 6 项核心测试（共 131 项）、固定 fixture 的 Chromium 安装/启用/独立预览/停用/卸载流程；新 CI 待确认。公开来源已核实存在，尚未实际运行新采集 CLI 或验证用户网络。
- 范围仅 Codex/Gemini CLI 版本；非 ChatGPT/Gemini 网页产品完整日报，不使用 LLM 摘要、不自动更新/归档。刷新需生成新包后显式卸载旧快照、安装并启用；无业务资源。采集程序位于可信开发 CLI，未接入动态插件网络权限/任务 broker。卸载移除安装副本，外部导出及仓库源码由操作者管理。
- 跨注册表生命周期协调仍遵循 ADR 0004，本轮未开放跨注册表写入、动态依赖或更改现有运行准入；优先验证可用业务切片。仅可信本机，禁止公网。

## 下一轮有序 TodoList
- [ ] 核实 feat/ai-release-intelligence 在途 PR 最新 head 的完整 CI；修复失败，通过后合并。
- [ ] 真实联网采集验证（不把 fixture 当真实发布），增加官方 ChatGPT/Gemini 产品更新源、时间窗口与稳定快照刷新方案；按网络授权、源级状态与任务进度逐步接入业务。
- [ ] 按 ADR 0004 落实可恢复跨注册表协调、明确锁序与父子/依赖准入，禁止旧 CLI/Web 绕过；共享镜像引用/物理卸载、业务数据二次确认与故障注入。
- [ ] 动态前端、Kernel broker、PostgreSQL/Drizzle 归属权限、历史归档、审批审计、升级回滚与真实任务进度；网络诊断及亲属图谱。

## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright。
- 公开仓库禁止个人数据、密钥和运行日志；每轮同步文档、版本、兼容及真实验收。

专题：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/adr/0004-unified-plugin-catalog.md。
