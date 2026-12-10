# Changelog

## Unreleased — 2026-12-10
- 初始化公开仓库及立项文档。
- 导入模块状态机、规划目录、JSON 持久化、API 与 12 项原型测试；适配 1Panel 风格工作台。
- 添加 pnpm workspace 基础配置及忽略规则；API 拒绝无效 JSON，写入临时文件清理。
- 配置 GitHub Actions 核心测试、类型检查、生产构建及本机 HTTP smoke test。
- 原压缩包测试 12/12 通过；首次远程 CI core 通过、安装成功，第三方声明文件类型报错，添加 skipLibCheck；后续 CI 与锁文件待确认。
- 第二次 PR CI 通过类型检查与生产构建，HTTP POST 返回 403；修复本机来源校验，新增 3 项单元测试与跨来源拒绝 smoke test，前移锁文件上传步骤。
- 真实插件安装/卸载、认证、数据库和业务能力仍待实现。
