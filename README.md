# LifeOS

AI 驱动的个人插件化应用平台。主要参考 1Panel 的管理界面与应用生命周期。

## 当前状态
V0.1 Foundation 开发中。主分支已具备真实插件包管理、文件事务恢复、父子依赖启停、Web/CLI 安装卸载及数据保留、重装与二次确认清除。规划模块登记与真实插件管理分别展示。数据库、认证、动态运行及业务插件待实现。

## 本地开发
Node.js >=22.16，pnpm 10.11.0。
```bash
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```
访问 http://127.0.0.1:3000。仅本机开发，禁止公网部署。
`pnpm test`、`pnpm typecheck`、`pnpm build` 用于验收。已通过远程依赖安装、类型检查、生产构建与 HTTP smoke；锁定依赖后的 CI 48558465434 已通过，PR #2 已合并。

## 插件开发
SDK API v1 声明校验已合并：`pnpm plugin:validate plugins/example/manifest.json`。PR #4 已合并，支持 plugin:create、plugin:pack 和 plugin:inspect，详情见插件规范；PR #5 已合并文件 Supervisor；PR #6 已合并 /plugins 本机管理 UI 与 API；本轮开发分支新增静态启停与 HTML 源码预览。动态运行、真实页面渲染及数据库待实现。

## 文档
- [AGENTS.md](AGENTS.md)
- [HANDOFF.md · 当前开发交接](docs/HANDOFF.md)
- [产品设计](docs/PRODUCT.md)
- [架构](docs/ARCHITECTURE.md)
- [插件规范](docs/PLUGIN_SPEC.md)
- [文件 Supervisor](docs/SUPERVISOR.md)
- [环境](docs/SETUP.md)
- [实际实现](docs/IMPLEMENTATION.md)
- [变更记录](CHANGELOG.md)
- [路线图](ROADMAP.md)

公开仓库用于开发和 CI；个人数据、密钥和运行文件留在私有环境。许可证待确定。

静态插件启停及 Chromium 生命周期测试已通过 PR #7。PR #8 已合并并验证 `pnpm plugin:serve`（独立回环端口 3001），用于插件管理中的静态页面预览；仅可信本机使用，需与主服务共享插件存储。

第十三轮开发分支：`pnpm dev` / `pnpm start` 统一启动两个服务；单独调试可用 `pnpm dev:shell`、`pnpm start:shell`、`pnpm plugin:serve`。固定回环端口 3000/3001，健康状态可在插件管理中心查看。新 CI 待确认。
