# 窗口 D · 插件引擎交接

## D-01：跨注册表图预检
- 基线：main 8e7df50ce7c927dd27acfd0722ecf399d1648a60（PR #20 已合并）；独立分支 feat/kernel-graph-preflight。
- 读取 AGENTS、ROADMAP、PRODUCT、HANDOFF、ADR 0004、SDK 与两个注册表实现。保留七项业务排除和既有业务插件行为。
- 新增内部 catalog-write-plan.ts：复用 SDK 完整图校验，模拟 install、replace（未来升级前置检查）、uninstall；稳定依赖拓扑、跨注册表重复 ID、精确版本、循环、后代逆序和外部依赖阻塞；绑定规范化声明、来源、期望开关、注册表 revision 与请求，支持重新预检。
- 新增 6 个 node:test 测试。无新增依赖、迁移、公共 SDK/API/CLI 或旧入口行为变更；未修改全局文档及其他窗口文件。
- 验证：本次本地容器不能解析 github.com，未获得完整 checkout；新增测试、完整测试、类型检查、构建与 OCI/Chromium 均以该 PR 对应 GitHub Actions 实际结果为准，提交时尚未确认。
- 边界：新模块仅内部纯图规划，尚未接入执行入口，token 不构成授权；replace 仅模拟完整图，尚无版本迁移/回滚。managed.* 仍只支持独立离线工具。跨注册表写操作、锁、审批、未决收据、资源归属与业务数据清除保持原限制。

## 下一轮
1. 核实此 PR 最新 head 的 core、application、oci-experiment，单列 live probe；集成窗口负责合并。
2. 设计统一协调入口与锁序 managed → static → approval → receipts；核对全部旧 CLI/Web 变更入口、配置根目录与锁重入，先做并发/故障注入测试。
3. 接入权威状态版本并在同锁域重算预检，保留静态/managed 现有安装与数据兼容。
4. 再引入混合父子启停、阻止调度、运行确认、可恢复事务；之后推进资源归属、数据隔离、升级/回滚、权限与调度。

## 协调声明
新增内部模块，不导出到公共 SDK。其他窗口可继续使用现有 Manifest v1、静态包与刷新接口；任何未来共享接口/锁约定变更先通知集成窗口，不修改业务插件路径。
