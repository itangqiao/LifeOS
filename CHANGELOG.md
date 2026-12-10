# Changelog

## Unreleased — 2026-12-10
- 初始化公开仓库及立项文档。
- 导入模块状态机、规划目录、JSON 持久化、API 与 12 项原型测试；适配 1Panel 风格工作台。
- 添加 pnpm workspace 基础配置及忽略规则；API 拒绝无效 JSON，写入临时文件清理。
- 配置 GitHub Actions 核心测试、类型检查、生产构建及本机 HTTP smoke test。
- 原压缩包测试 12/12 通过；首次远程 CI core 通过、安装成功，第三方声明文件类型报错，添加 skipLibCheck；后续 CI 与锁文件待确认。
- 第二次 PR CI 通过类型检查与生产构建，HTTP POST 返回 403；修复本机来源校验，新增 3 项单元测试与跨来源拒绝 smoke test，前移锁文件上传步骤。
- 修复提交 de31ded 的完整 CI（48557717334）成功；PR #1 已合并旧提交，重新提交通过验证的修复并准备固化锁文件。
- PR #2 复验 CI 全部通过；导入成功构建的 pnpm-lock.yaml，强制 frozen 安装，移除临时锁文件日志步骤；最终 CI 待确认。
- frozen CI 48558465434 全部通过，合并 PR #2（98b8229）。
- 新增 Plugin SDK API v1、Manifest 校验 CLI、示例声明、11 项单元测试及 ADR 0002；新分支 CI 待确认。
- PR #3 SDK 完整 CI 48559152218 通过并合并（398815e）。
- 新增插件脚手架、JSON 包 v1、包完整性和路径校验、9 项测试与 CLI smoke；新 CI 待确认。
- PR #4 CI 48559836447 全部通过并合并（a48d74a）。
- 新增文件 Supervisor：实际安装与物理卸载、依赖阻断、业务文件保留及二次确认清除、兼容重装、CLI 和 9 项测试；新 CI 待确认。
- PR #5 首次 CI application 通过、core 42/44；修复异步安装异常，新增文件事务 journal、提交标记、锁内恢复及 7 项回归测试，待 CI。
- 插件执行、UI 接入、认证、数据库和业务能力仍待实现。
