# 测试与验收

本地运行 pnpm test、pnpm typecheck、pnpm build。

GitHub Actions Foundation CI 使用公开仓库标准 Ubuntu runner。core job 无第三方依赖，执行 12 项状态机与持久化测试。application job 安装依赖、类型检查、生产构建并启动本机 HTTP smoke test，验证首页、模块查询与安装登记。首次生成的 lockfile 作为 CI artifact 留存，后续审查并提交后使用 frozen 安装。

首次 CI（run 48557093333）：core 通过，依赖安装成功，类型检查在 lucide-react 和 Next.js 第三方声明文件报错；采用 skipLibCheck 保留业务源码 strict 类型检查并跳过依赖声明文件检查。修复后的 CI 待确认。后续审查并锁定依赖兼容版本。

当前尚无浏览器交互测试、完整插件隔离测试或物理卸载验收。工作流执行结果以对应 commit 的 Actions 记录为准。
