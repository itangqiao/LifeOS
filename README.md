# LifeOS

AI 驱动的个人插件化应用平台。主要参考 1Panel 的管理界面与应用生命周期。

开发时从页面找组件、API、Hook 或插件实现，见 [源码目录标准](docs/SOURCE_LAYOUT.md)。

## 当前状态
V0.1 Foundation 开发中。已提供 AI 情报、网络诊断、家谱和 WebDeck 网页收藏插件的正式宿主入口与生命周期；WebDeck 原生插件及统一 HTTPS 宿主已在 #137 合并，插件自有运行时依赖归属在 #142 合并，个人本机部署待验。通用插件认证与运行权限仍按实际契约提供，禁止公网部署。

## 本地开发
Node.js >=22.16，pnpm 10.11.0。
```bash
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```
访问 http://127.0.0.1:3000（普通本机开发）。WebDeck 正式部署需统一 HTTPS，见 [WebDeck 本机部署](docs/SETUP.md#webdeck-正式本机部署)。仅本机使用，禁止公网部署。
`pnpm test`、`pnpm typecheck`、`pnpm build` 用于验收。已通过远程依赖安装、类型检查、生产构建与 HTTP smoke；锁定依赖后的 CI 48558465434 已通过，PR #2 已合并。

## WebDeck 正式部署

WebDeck 已使用 LifeOS 原生界面、统一 HTTPS 与插件中心安装/启停。根工程使用 pnpm 冻结依赖，PG/Better Auth 使用保留的 plugins/webdeck/runtime 冻结依赖；独立 WebDeck UI 构建和生产启动入口已删除。已有账号与数据库按 [正式本机部署指南](docs/SETUP.md#webdeck-正式本机部署) 保留，先备份、只读预检，再构建启动。

## 插件开发
SDK API v1、独立打包、静态/受控 OCI 生命周期详见 [插件规范](docs/PLUGIN_SPEC.md) 与 [Supervisor](docs/SUPERVISOR.md)。当前进度以 HANDOFF、版本档案和实际 CI 为准。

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

`pnpm dev` / `pnpm start` 统一启动两个服务，默认使用回环端口 3000/3001。若 3000 已被其他项目使用，运行 `LIFEOS_SHELL_PORT=3002 pnpm dev` 并打开 http://127.0.0.1:3002。独立预览仍监听 3001，仅允许配置的工作台端口嵌入。分开启动方式见[环境搭建](docs/SETUP.md)。

## 首个业务插件
[AI 产品情报](plugins/ai-intelligence/README.md) 提供 Codex/Gemini CLI 官方版本快照，可生成独立安装包；PR #18 已通过确定性生命周期 CI；真实联网采集需单独核查。

第二十六轮开发分支支持 `pnpm ai:intelligence:refresh --confirm-local-refresh` 原地更新已启用情报插件，四请求全部成功才提交；待新 CI。

## 已启用应用入口（PR #62 已合并）
工作台默认展示真实安装且有效启用的静态应用。启用后从侧栏或插件管理的「打开应用」进入 /apps/<id>；停用或卸载后入口消失。独立页面仍使用 127.0.0.1:3001 的受限 iframe，源码检查保留在开发者预览。旧规划登记保留为独立规划目录。Foundation PR CI 48614150684 四项成功，362/362，实际 Chromium 验证导航、移动端和跨标签停用。更新本地 main 后重启 pnpm dev；旧规划登记数据保持，动态执行与生产权限仍关闭。

### 应用使用体验（PR #64 已合并）
规划目录只读，历史数据及 API 保留兼容；实际操作集中在插件管理。管理页约每3秒及聚焦复核真实状态，失败隐藏入口并阻止基于旧状态的启停/卸载。新增三个真实业务包的独立 Chromium 联合验收，AI/网络使用离线样例、家谱使用虚构资料；Foundation PR CI 48615781841 四项成功、362/362；专项 48615783044 实际三业务包安装、桌面/移动、跨标签及停用卸载均通过。用户本机仍需独立验收。

### 业务插件安装引导（PR #66 已合并）
首页与插件管理提供三个业务插件的实际状态、固定本机生成命令及安装入口。复制命令后由操作者在仓库根目录执行；网络采集、家谱输入、第三方依赖安装均需显式操作。应用页可重新读取已安装快照或在新标签查看受 CSP sandbox 约束的独立页面。无自动安装、更新覆盖或采集授权。Foundation 48617316815 四 job、363/363，三业务联合专项 48617317119 成功。新标签为独立静态快照，已打开内容不会自动回收；受 CSP sandbox 限制。用户本机仍待验。

## 自动日报本机部署（#90/#93 已合并）

任务中心支持每日 08:00 北京时间完整日报的明确授权与撤销、收据及 Worker 锁观察。使用冻结依赖、专用本机 PostgreSQL 17 Unix socket/peer 与独立前台 Worker；默认关闭，需操作者按 [本机部署指南](docs/workstreams/kernel-worker-deployment.md) 验收。Shell 仍仅回环监听，禁止公网暴露。用户实际环境及首次每日运行待验收。
