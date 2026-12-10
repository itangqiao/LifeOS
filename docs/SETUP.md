# 环境搭建

## 原型
- Node.js >=22.16；pnpm 10.11.0（可通过 Corepack 或已安装的 pnpm 使用）。
- `pnpm install`、`pnpm dev`，打开 http://127.0.0.1:3000。
- `pnpm test` 使用 Node 内置测试运行器；`pnpm typecheck` 与 `pnpm build` 依赖安装成功后执行。
- 数据默认在 .lifeos/modules.json，可通过 LIFEOS_DATA_DIR 指定。不要把目录或真实日志提交到 Git。测试使用临时目录。
- 首次依赖安装应生成并提交 pnpm-lock.yaml；当前没有锁文件，CI 首次解析尚待验证。
- 原压缩包 12 项测试在 Node 22.16 本地通过；此导入分支的 UI 及存储适配有调整，须由 CI 独立确认。
- 尚无认证；只允许回环访问，不应配置反向代理或绑定公网。PostgreSQL 与 Docker 部署后续实现。
