# LifeOS

AI 驱动的个人插件化应用平台。主要参考 1Panel 的管理界面与应用生命周期。

## 当前状态
V0.1 Foundation 开发中。当前为本机模块登记原型，支持父子依赖、启停、卸载数据意向及操作日志。真实插件包、数据库、认证和业务插件待实现。

## 本地开发
Node.js >=22.16，pnpm 10.11.0。
```bash
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```
访问 http://127.0.0.1:3000。仅本机开发，禁止公网部署。
`pnpm test`、`pnpm typecheck`、`pnpm build` 用于验收。已通过远程依赖安装、类型检查、生产构建与 HTTP smoke；当前锁文件提交后的 frozen CI 待复验。

## 文档
- [AGENTS.md](AGENTS.md)
- [产品设计](docs/PRODUCT.md)
- [架构](docs/ARCHITECTURE.md)
- [插件规范](docs/PLUGIN_SPEC.md)
- [环境](docs/SETUP.md)
- [实际实现](docs/IMPLEMENTATION.md)
- [变更记录](CHANGELOG.md)
- [路线图](ROADMAP.md)

公开仓库用于开发和 CI；个人数据、密钥和运行文件留在私有环境。许可证待确定。
