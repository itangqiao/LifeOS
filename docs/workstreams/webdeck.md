# WebDeck #122 — LifeOS 标准网页收藏插件

## 当前实现与部署状态（2026-12-12，权威状态）

#142 合并提交 `fb731cd` 将 Better Auth、PG17 适配器、初始化/迁移/只读预检及 HTTPS/PG smoke 归属 `plugins/webdeck/runtime/`，删除旧 `services/webdeck/`。生产进程由 LifeOS 原生宿主管理；WebDeck 通过标准插件目录、安装/启停/升级/卸载、原生 UI、统一 HTTPS 与宿主认证接入。插件专用 `runtime/package-lock.json` 保留为运行/运维依赖隔离，不构成独立产品或独立生产服务。#143/#144 同步正式部署指南与交接文档；#145 清理插件中心旧手动打包说明及 `LIFEOS_WEBDECK_ORIGIN`，用户操作统一为内置目录一键安装/更新和宿主服务管理。

最新主线 `f6eb2e6` Foundation CI `48917655222` 四项成功；#145 的确定性测试、Business Apps/Chromium 安装引导验收成功。独立 AI 来源探测在 PR CI 中曾返回 HTTP 403，主线合并后探测成功。自动化 fixture 覆盖原生生产 launcher、隔离账号/数据库、停用自动停止、保留数据重装和浏览器界面。个人 Mac、真实账号、既有收藏、本机证书信任、DNS/端口及 PG17 尚待现场验收。

唯一执行指南：[docs/SETUP.md](../SETUP.md#webdeck-正式本机部署)。本文件下方 W0/W1、独立 `services/webdeck`、旧双域和服务网关内容均为历史设计/验收记录；不得照搬旧命令或恢复旧独立服务。当前生产不执行既有库空库初始化、不自动迁移 Cookie、不清理用户数据库或插件存储。


## 历史记录：WebDeck 原生交付与旧架构清理（已由 #137/#142 完成）
2026-12-12 #137 5e44ca4 五项 CI 全绿；真实 PG17/HTTPS Job 150242010229 验证既有账号、原生 React、无 iframe、单一 HTTPS、无独立监听、启停重装。基于该验收删除独立服务、构建和 UI 回退，原生为唯一生产模式。LifeOS 启动时配置 LIFEOS_HTTPS_ORIGIN、LIFEOS_HTTPS_KEY、LIFEOS_HTTPS_CERT；保留 WEBDECK_DATABASE_URL、WEBDECK_AUTH_DATABASE_URL、WEBDECK_AUTH_SECRET 和离线初始化/迁移/预检，旧 WEBDECK_ORIGIN、WEBDECK_TLS_*、LIFEOS_WEBDECK_* 不再作为产品入口（旧 managed 配置明确提示迁移）。保留两套 PG 运行角色和所有数据；原用户重新登录，不自动迁移 cookie。统一宿主代理仍剥离非插件请求 cookie，固定插件 API 接管认证。独立 React/esbuild 锁与构建删除；Playwright 固定版本作为纯测试依赖，原有真实拖拽/导入导出/移动/尺寸等用例迁到原生生产 launcher，同一既有账号数据进行停用/重装/端口保护回归。保留隔离旧认证路径仅用于兼容回归，生产不暴露；保留唯一实际需要的 Better Auth/PG 驱动及离线操作工具。新 SHA 必须完成全量 CI 和真实截图，未通过前保持 Draft，禁止删库/提前合并。


## 历史记录：WebDeck 标准插件联合候选（已由 #142 完成）
2026-12-12 P0 独立联合候选：基线 #132 00b94ee（含 #131 main b8d7578、#130 d1ae954），合入 #133 3ddea07 的只读预检、#134 ec230a0 已通过四项 CI 的宿主限制、#135 3739b4d 的原生组件与根依赖候选及 #136 b9d62a4 的同源认证策略。保留 #132 注册安全凭证、#133 证书/PG17/角色预检和双方真实测试；处理 http-smoke 预检 parent 配置及原生身份测试冲突，删除旧 UI 源码副本与 npm 独立 start。当前原生 UI 与宿主 API 仍需实际接通并验收，禁止提前合并或删除数据/认证/隔离服务。此集成候选尚未验证新 CI。P0 验证依赖、根锁与真实 PG/HTTPS/Chromium，安全等价后删除临时构建和服务；P1/P2 暂停。


## 最新用户决策：标准插件实际重构（2026-12-12，优先于历史方案）
2026-12-12 用户再次明确：本次要求实际重构既有 WebDeck 为 LifeOS 标准插件，清理与标准插件交付无关的代码、配置、依赖、构建及部署入口。取消独立产品/独立网页客户端作为交付目标、独立 MV3/newtab 与 Tauri；未来浏览器扩展由 LifeOS 整体承担。优先审查并复用现有插件契约、导航、宿主认证/授权、资源及生命周期；保留 WebDeck 业务 UI、收藏/分组/拖拽/搜索/壁纸、导入导出及已有数据。独立 HTTP/TLS 网关、登录、服务进程和专属打包须逐项核对依赖，能由宿主安全接管的部分完成迁移后删除；若宿主尚缺必要能力，仅补最小固定安全接口，禁止绕过授权或提前删除仍被引用的实现。保留 PG 数据、备份及迁移/回滚，默认禁止清除用户数据。先审查实际代码与在途 PR，独立重构分支，完成标准安装启停升级卸载、实际浏览器及其他插件回归后再合并。


2026-12-11；设计候选，尚无 WebDeck 运行代码。审查基线 LifeOS cd8dca5095f945dc779b1079003f9ddff9349e89。用户明确批准统一 React/Next.js/TypeScript/PostgreSQL，首版数据库持久化和跨设备共享；独立网页与 LifeOS 嵌入共用业务实现。以下原立项记录中涉及浏览器扩展的历史调研，以 2026-12-12 产品形态调整为准。

## 最新产品形态决策（2026-12-12，覆盖下方历史设计）
2026-12-12 用户明确调整：WebDeck 是 LifeOS 标准业务插件，统一由插件中心管理安装、启停、升级与卸载。取消独立 WebDeck 浏览器扩展/MV3/新标签页替换、独立扩展权限与打包任务。未来 LifeOS 整体浏览器扩展形态仅作为待用户批准的候选，由宿主统一提供权限、生命周期与入口；WebDeck 通过标准插件接口接入。实际重构并移除独立产品相关架构；保留业务数据、功能与安全边界。

## 产品与视觉

以用户两张截图为依据：独立网页收藏入口位于左侧「应用」分组末尾（2026-12-12 用户截图反馈调整）；启用时才显示。嵌入模式保留 LifeOS 左栏，点击后内容区整体呈现收藏桌面（隐藏概览卡片及多余通用页头）；右侧窄栏显示可命名、可排序的页面分组，例如工作、学习、生活、工具。右栏支持折叠、窄屏下拉/抽屉，键盘可操作。独立模式去掉 LifeOS Shell，保留同一桌面和右栏。收藏桌面以用户示例的图标密集网格、半透明分组面板、可选本地壁纸和居中搜索为主；图标组是文件夹/容器，页面分组是切换整张桌面的导航，二者分别建模。
- 首屏搜索：本地收藏按名称/网址/标签查找；明确选择搜索引擎时才发送搜索词，支持键盘、搜索模板与外链。默认无搜索词遥测。
- 单个网站卡片/图标：名称、URL、图标、打开方式；文件夹及页面分组增删改、移动、排序、拖拽/键盘替代。子文件夹有限深度，防循环；桌面布局采用响应式逻辑网格，避免两台设备不同尺寸互相覆盖。初始空态、示例可选择导入，不自动注入私人网址。
- 背景：纯色或用户上传静态壁纸、透明度/遮罩，轻量模式降低图像分辨率和动画；首版关闭远程背景与自动探测。支持深浅主题、收藏密度、图标大小；首版不复刻整套 OS 窗口管理。
- 导入：浏览器 Netscape HTML（保留目录结构）、WebDeck 版本化 JSON（布局/分组/图标引用）、导出、预览冲突与选择合并/跳过/新建；导入是原子批次，默认合并保护原有数据。原标签页产品的专用格式先确认用户实际导出样本再适配；禁止猜测私有格式。LifeOS 首页旧 localStorage 收藏只允许用户显式预览迁移，不自动迁移/删除；后续首页可引用 WebDeck 的同一数据，避免永久双份。
- P1 小组件：复用现有 home-dashboard 时间计算/倒计时的纯函数（验证边界），新增模块自己的 UI 适配，按需读取；计划、便签和天气按明确数据契约决定共享。节假日/农历需核对来源。桌面优先，移动适配不需要复刻桌面尺寸。
- 七项排除保留。URL 收藏本地/远程服务只进行用户点击打开；不恢复独立服务器管理、容器监控、数字资产、网页全文归档、AI 标签、通用第三方脚本/插件市场。

## 开源复用调查（2026-12-11，GitHub 元数据及上游文档/部分源文件）

本轮为实查资料与源码清单，尚未安装、构建、测内存或完成候选 POC；星标及 pushed_at 为观察快照，不是质量证明。以下许可证为当时 GitHub 元数据或实际 LICENSE；固定选定版本仍须递归审计。LifeOS 根目录当前无可见 LICENSE/NOTICE；正式引入第三方源码或分发前由集成确认项目许可与署名策略，保留第三方原许可证/NOTICE/修改说明；不因公开仓库就假定任意复制权。

| 项目 | 栈/能力及观察 | 复用决定 |
|---|---|---|
| [Homarr](https://github.com/homarr-labs/homarr) v2.16.0（dev head 23c8161，5531 stars） | TypeScript/Next.js、可编辑网格、认证；[数据库环境变量](https://homarr.dev/docs/advanced/environment-variables/)支持 PostgreSQL，v2 去 MySQL；实际读取 tag 的 LICENSE 为 Apache-2.0，package catalog 含 dnd-kit、Drizzle 相关包、Mantine、tRPC 等大量依赖 | 首选局部复用/二开候选：先实际定位 board layout、拖拽、图标/编辑模式的可分离代码，审查依赖与许可，验证能否无完整 Homarr 运行时移植；整站 fork/独立服务对照仅做上限基线 |
| [Mue](https://github.com/mue/mue) head 678e1d7（777 stars） | BSD-3-Clause；读取 package.json：React 19.2.3、Vite、dnd-kit core/sortable、背景与快速链接；仓库版本 7.6.0、最新 release v7.6.1-beta | 首选扩展参考：本地 bundle、快捷链接、背景/搜索、离线启动；局部复用先排除额外字体、遥测与服务 |
| [Homepage](https://github.com/gethomepage/homepage)（34033 stars） | GPL-3.0、Next.js、服务入口及书签、YAML 配置 | 借鉴密度与分类；配置方式与多设备可编辑桌面不同，不复制代码或引入服务 |
| [Dashy](https://github.com/lissy93/dashy)（27197 stars） | MIT、Vue、编辑器、图标/主题、组件 | 功能/交互参考，技术栈差异大，暂不 fork |
| [Sun-Panel](https://github.com/hslr-s/sun-panel)（5448 stars） | MIT、Vue、个人导航与服务入口 | 中文导航体验参考；不切换 React |
| [Linkwarden](https://github.com/linkwarden/linkwarden)（20661 stars） | AGPL-3.0、Next.js/TS、收藏、归档与扩展 | 导入/数据设计参考；避免未审计的网络 copyleft 源码合并，不部署全文归档 |
| [Karakeep](https://github.com/karakeep-app/karakeep)（31179 stars） | AGPL-3.0、Next.js/TS、收藏及导入器、扩展、全文搜索 | 导入/跨端体验参考；不引入抓取/AI 索引/额外服务 |
| [linkding](https://github.com/sissbruecker/linkding)（11510 stars） | MIT、Python、轻量自托管收藏管理 | HTML 导入导出语义/API 参考；不引入第二套数据库与后端 |
| [nightTab](https://github.com/zombieFox/nightTab) / [Tabliss](https://github.com/joelshepherd/tabliss) | GPL-3.0；背景、组件及标签页布局；元数据最后 push 分别 2024-10-19 / 2024-08-19 | 视觉参考，不作为当前代码底座 |
| [Tabset NewTab](https://github.com/tabset/newtab) head 0c1b2a7（4 stars） | React/TS/Vite/MV3，Dock、收藏、壁纸和搜索；元数据无明确 license，读取 LICENSE 404 | 仅看公开功能，不复制任何代码；排除作为底座 |

成熟基础库：候选 [dnd-kit](https://github.com/clauderic/dnd-kit) MIT（head ccaf3d5，17936 stars）；优先验证 core@6.3.1 + sortable@10.0.0（Homarr/Mue 已采用的直接候选，不代表 LifeOS 已锁定），拖拽、跨文件夹移动、键盘；[react-grid-layout](https://github.com/react-grid-layout/react-grid-layout) MIT（head 0952c56，release 2.4.0，22504 stars）仅当确需自由尺寸、碰撞压缩时与 CSS Grid + dnd-kit 对比。默认只引入一套布局拖拽实现；P0 使用真实数据验证排序、文件夹及断点，失败后换方案。WXT（MIT，head 777f1c5）仅为历史调研，独立 WebDeck 打包候选已取消；React/Next/TS/pnpm 保持现有主栈，扩展无需加载 Next runtime。Drizzle + node-postgres（与现有设计和 PG 能力兼容）及 Better Auth 为 P0 数据/身份候选：固定版本、审计、安全配置与现有 authority 的适配尚待实测；不自研密码/会话协议。

### 首轮比较实验（尚未执行）
A. Homarr v2.16.0 选 board/edit/grid/图标相关源文件，列 import graph、许可证/NOTICE、独立运行需 Mantine/tRPC 等包的范围；原版独立运行作为性能/维护成本上限，禁止接入真实 Docker/服务凭据。
B. Mue 局部提取静态组件及浏览器入口，去除遥测、网络背景、无关字体；比较 CSS Grid + dnd-kit 与 A 的可分离核心；统一虚构数据 200/1000 收藏、10 页面、两层文件夹、静态壁纸。
C. 同一 React 19、TS、Next 16 主栈生产构建及静态 extension bundle，真实 Chromium 拖拽、触屏、键盘、移动断点；记录 bundle gzip、启动时间、内存、实际依赖/锁、直接和传递许可证、升级回退。优先采用可分离上游代码，不能分离或预算超限则仅复用成熟库；禁止直接整站引入几十种集成、额外 Redis/搜索服务。批准前不提交 vendor 代码或依赖锁。

## 架构：业务归属与宿主分离

保持现有根 Next.js 应用和 pnpm workspace，避免一次性搬迁所有目录。建议 plugins/webdeck/ 下保存 manifest、core（纯 TS 领域模型、验证、导入导出）、ui（React、独立 CSS token、注入 adapter）、server（仅服务器 service/repository/migration/auth adapter）、entrypoints（独立网页与 LifeOS 标准插件宿主）。后续必要时将包移到 packages/，保持单向 import：ui→core + transport interface，server→core，宿主→adapter。core/ui 不引用 next/link、Node、数据库或全局 LifeOS store；宿主注入 navigation、settings/auth、网络 client、文件读写和 lifecycle。共享组件/主题 token 按接口复用而非深层 import 整个 Shell。
- 建议 ID webdeck.bookmarks（待注册验证），LifeOS /apps/webdeck.bookmarks 在真实有效启用时挂载固定可信组件；Core 独占顶部菜单注册、共享锁。当前原生静态包禁止数据库资源及动态任意代码，正式方案需 D/Kernel 仅支持固定受信 WebDeck 模块及有界 DB 权限，参考 family-archive-host、已有 namespace/transaction/migration/authority。不得把受信入口扩展为任意插件执行，也不得假装现有安装器支持 DB。
- 先共享一套 server/数据库与两个网页入口（嵌入/独立）。独立网页进程由同一 WebDeck 代码构建运行，可在 LifeOS 整体停止后继续连接同一服务端 DB；也可由 LifeOS 进程宿主提供同一 API，切换采用明确单一权威服务配置，禁止两套独立数据库同时写入。独立部署不需 AI Worker/其他插件；剥离不要求停止 LifeOS 使用。
- 独立 WebDeck MV3 方案取消。未来 LifeOS 整体浏览器扩展需单独批准，并由宿主统一管理插件、安全权限和入口。
- 独立 Tauri 客户端保持暂停；未来 LifeOS 宿主形态另行评估。
- 分发/剥离演练：相同 DB 备份恢复到独立进程，LifeOS 嵌入仍可连同一个权威后端；停止 LifeOS 后独立页可读写并在恢复后显示同一版本。浏览器离线可查看缓存，编辑离线队列待 P1 实测，首版离线明确只读，不虚报同步。

## PostgreSQL 17 + 跨设备数据（P0 必须）

当前 PG17 Worker 是专用调度数据库/角色，数据库内部契约已有隔离 fixture；生产业务连接、认证及授权仍未全面接通。复用同一 PostgreSQL 17 实例/安装，不借用 Worker 队列数据库、账户或把其角色升权。建议独立 webdeck 数据库（可独立 pg_dump/restore）及 webdeck schema、独立 migration owner 和最小权限运行角色；既有 namespace authority 只在业务适配明确完成时使用。独立授权、配置及迁移均由可信操作者办理；初期无需 Redis、WebSocket 常驻或额外 DB 实例。
- user/account/session：复用成熟 auth 库与 server-validated session；单用户起步，所有业务实体显式 owner_id，禁止客户端指定信任主体。浏览器同源 HttpOnly Secure/SameSite session + CSRF；扩展/桌面经授权码或显式绑定设备的短期 scoped token，凭据放扩展 storage/系统 keychain，撤销/过期/退出清理缓存。未来宿主 token 流仅在 LifeOS 整体形态获批后验证；禁止明文 DB 凭据进客户端。
- board: id, owner_id, name, position, revision；folder: id, owner_id, board_id, parent_id, name, position；bookmark: id, owner_id, board_id, folder_id, title, url, icon_asset_id, position, updated_at, revision。跨表复合 owner/FK、唯一约束、树深/循环校验；移动、重排、导入事务化。
- tile/layout: id, owner_id, board_id, kind, entity_id, breakpoint, x/y/w/h 或 position, config_version, config jsonb；最小 typed schema 校验，禁止 HTML/JS/SQL 任意执行。assets: owner_id, sha256, mime, size, private storage key, reference count/ownership；settings: owner_id, theme, search engine, density, wallpaper ref, revision；device/revocation 及幂等 mutation receipt。类型/表名仍为逻辑设计，待 SQL 审核，不承诺具体实现。
- API v1：GET boards/snapshot（ETag/If-None-Match、压缩、分页/有界快照）；POST validated mutations（operation ID、base revision/If-Match），201/200/409/401/403/422 明确语义；单事务检查 owner、revision、变更并递增。冲突返回服务器版本，客户端显示重载/重新应用，禁止无提示最后写入覆盖。P0 前台切换/编辑后/手动刷新 + 可见时低频条件请求（目标 15–30s；后台 0 次）；两个设备在线可在操作后刷新看到相同布局，P1 再优化多标签共用缓存与离线重放。
- 上传壁纸/图标：限制大小、尺寸、MIME 并解码重编码安全栅格；文件用私有持久卷 + DB 元数据，资产同步读经鉴权；JSON/HTML 导入不执行内容，限制文件/数量/深度、过滤 URL（HTTP/HTTPS，允许正常 LAN 收藏，禁 script/file/data/凭据 URL）；不自动向任意 URL 抓 favicon 或发服务器请求，默认字母图标/用户上传/经核验许可的本地图标，避免 SSRF 与隐私外泄。搜索仅固定 allowlist 或严格验证的模板，不能变成后端代理。
- 跨设备访问 P0：默认保持现有 LifeOS 127.0.0.1 及 checkLocalRequest；禁止简单改为 0.0.0.0 或将整个 Shell 对外暴露。只公开独立 WebDeck 认证服务，经可信 LAN/VPN + HTTPS/明确代理信任与允许来源；不暴露其他插件 API/DB 端口，连接密钥不入 Git。两个真实设备或两个隔离 browser context 的跨设备验收分别记录；真实 MacBook/Mac Studio 需操作者确认。越权、CSRF、撤销、重放、缓存串号、并发及断线必须有负例。
- 卸载：嵌入停用/卸载只停止该宿主入口、撤销其授权；独立实例若仍被用户明确授权使用，保留共享服务和数据（显示共享引用）。最终卸载默认保留数据库/资产；确认 purge 需展示所有客户端影响、检查无共享引用、备份与单独二次确认；不删除其他 schema 或 Worker。版本化 JSON 导出及真实 pg_dump/restore+资产一致性校验，迁移回退/兼容策略；异常时不报告成功。

## 性能验收预算（目标，非实测）

参考机器：用户 MacBook Air/Mac Studio，分别记录型号、OS、Chrome 版本、壁纸、fixture、生产构建、硬件加速及缓存。CI Linux Chromium 只验证相对性能与交互，不能代替真实 macOS 内存。固定 fixture 200/1000 网站、10 页面、两层文件夹、200KB 静态壁纸/无壁纸两组；冷/暖启动 5 次以上取中位数和 p95（正式 p95 至少 20 次）；基准空白新标签、完整 LifeOS、候选 WebDeck。分别新开 1/5/10/20 个标签、前台/隐藏 60 秒后观测，报告实际进程树/渲染器合计和增量，避免按标签假设线性独占。macOS 使用 Chrome Task Manager/Activity Monitor 及可用进程指标；JS heap 仅辅助，不代替 RSS/内存压力。
| 指标 | 初始验收目标 |
|---|---|
| 标准网页收藏首屏缓存可用 | p95 ≤ 300 ms（暖）；冷 p95 ≤ 800 ms |
| 初始 JS gzip | 独立 web ≤ 250 KiB（历史扩展预算不再作为门禁）；分块统计总下载量 |
| 渲染器增量 | 单页相对空白目标 ≤ 30 MiB，20 页整体增量目标 ≤ 600 MiB；记录共享进程，超预算需减重/重新评估，非保证 |
| 隐藏页 | 0 周期业务轮询、0 动画/秒级时钟；60秒平均 CPU 目标 <1% 单核，记录唤醒/CPU 样本 |
| 后端 | 本地读快照 p95 ≤ 200 ms、写入 p95 ≤ 300 ms（200条，20次）；1000条分页；DB pool 上限初始 5（后续按实测） |
| 断网/停服 | 缓存可查看；状态清晰，无白屏；P0 服务重启后数据一致；P1 离线缓存和冲突重放正式验收 |

启动不加载完整 Shell、插件管理、家谱、诊断、Worker；UI lazy load 编辑器、隐藏文件夹和重组件；图标本地复用/懒加载，静态壁纸压缩、停用模糊/动画可选；只渲染当前 board，必要时虚拟化；刷新采用 ETag、页面隐藏暂停；P1 跨标签合并刷新/缓存，禁止新标签每次拉全量。保留可访问性、键盘、拖拽替代，1280/1440/390/320 四视口深浅/高密度实际截图。

## 交付计划及停止条件

P0 必须（按顺序，实际数据/安全门禁）
- [x] W0：上游固定 tag/文件 import graph、许可证/传递依赖、Homarr 局部与 Mue/成熟拖拽对照 POC，记录实际构建、性能、选定复用范围；没有源码复用许可就只依赖合规库。
- [ ] W1：独立领域包、PG17 业务数据库最小迁移、auth/owner/transaction/版本/导入安全，真实隔离 PostgreSQL 两客户端并发、重启、备份恢复和越权/回滚。Core/D 审核固定可信入口与最小生命周期授权，保护 Worker。先独立 API 冒烟，避免完整泛化 broker。
- [ ] W2：页面分组、文件夹、图标、拖拽、搜索、壁纸、HTML/JSON 导入导出，独立网页 + 嵌入入口同源业务组件；用真实 PG 数据而非纯原型，深浅/四视口、键盘、空错忙态，原三个插件回归。
- [ ] W3：跨设备经认证独立服务（HTTPS/LAN/VPN）真实测试，数据同步与冲突、断网/重启、停用/保留重装/备份恢复/显式清除；独立运行演练及当前首页收藏显式迁移选择；P0 性能基线实测、用户截图复核。通过后首版可日常使用，停止 P0 代码扩展。
P1（主要）
- W4：独立 WebDeck MV3 新标签页扩展已取消（2026-12-12 用户决定）。标准网页性能与缓存优化仍可按需进行。
- [ ] W5：轻量小组件（日期、倒计时、时间进度，复用现有逻辑），自定义图标/尺寸及设置同步；按需要接入今日计划等数据，避免第二套生活模块。
P2（暂停）
- W6：独立 Tauri 客户端保持暂停；不得启动。

窗口：WebDeck 专项持有 plugins/webdeck、专题文档及自有测试；Core 持有 Shell 注册、共享依赖和发布；D 只提供实际缺口的 DB/认证/生命周期安全；其他业务保持原状态。不需要多窗口同时重复实现。单一验收 PR 逐步提交，实际 CI/截图通过才合并。每轮保留真实证据/已知问题/必要下一步。

## 交接
本轮仅立项与资料/部分源文件核查，无运行代码、依赖、PG 迁移或本机部署；未运行任何候选 POC，不能称已完成性能或可剥离性。#120 已实际合并 cd8dca5；既有首页 453/453、真实天气 HTTP200、实际 CI/截图证据在 PR #120，用户本机仍待验。下一步 W0 对照实验，不开启其他 P1/P2，不提前注册假入口或开放网络。

## W0 源码审查与实际对照候选（第二轮）
W0 源码边界已核查：Homarr v2.16.0 精确 c2a11834 的 packages/boards/src/grid/{engine,placement,types}.ts 仅相互引用，具备跨容器、碰撞、resize、事务取消；完整 section-grid / icon-picker 耦合 Mantine、Homarr context/API/auth/translation，不搬整套。Mue 精确 678e1d7 SortableList/SortableItem/DragHandle 使用 dnd-kit + react-icons；QuickLinks 依赖 localStorage/EventBus、默认 icon.horse 外联，禁止直接复用此存储/图标行为。暂定 CSS Grid+dnd-kit，Homarr 纯算法可选、Mue 交互参考；最终以 W0 真实 CI 为准。
上游精确 Git blob SHA 与 LICENSE 由隔离脚本校验，源码仅在 CI 临时工作区，不 vendor、不加入主锁；Mue fixture 每条显式本地图标，网络请求断言。三种切片共用 React 19、10 桌面/200与1000条数据、静态构建：原样 Mue 排序组件、直接 dnd-kit CSS Grid、直接 dnd-kit + Homarr 纯引擎。各测真实 pointer/keyboard、gzip 与浏览器首屏采样；Homarr 另测事务撤销、跨容器/resize 与循环拒绝。完整 Homarr 应用与真实 Mac 内存、Next/extension 正式打包不在本轮切片内；不以小样本冒充最终性能验收。运行依赖锁、npm audit 及许可证清单作为 artifact，结果待 CI。当前环境 npm/GitHub DNS 不可用，本地构建未执行。W1 仅在 W0 确定复用后推进，未接生产数据库。

### W0 第一轮实际证据与必要修复
W0 第一轮 39b54b8：实际 workflow 48762890978/job149907080953，8 个固定上游文件哈希、依赖安装成功；artifact16511402226 已下载复核，npm audit 0 漏洞，锁元数据 MIT/Apache-2.0/0BSD（react-icons 子图标仍需来源许可确认）。esbuild 三个 bundle gzip direct 76050 B、Mue 78160 B、Homarr 78388 B；原始 Homarr 算法跨容器/取消/循环/resize 通过，20次基准 200项 p95 2.215ms，1000项 p95 6.058ms。真实浏览器首组 pointer 已过，键盘复位等待超时（run.mjs:9:611），整体 CI 失败、无浏览器结果/截图。仅修复拖拽结束动画/焦点/键盘激活及落点公告的实际等待，保留排序断言；移动窄屏补可读 CSS。新 head 仍待实际验收。锁证据仅实验，未写生产依赖、W1 未启动。

### W0 第二次 CI 与修复
W0 ebc9706 实际验收失败：Foundation 48763268532/application149908385744 TS2307/TS7006，根 tsconfig 纳入隔离实验尚未下载的 upstream；W0 48763268360/job149908384483 键盘落点公告等待超时（run.mjs:9:883），无完整 browser 结果。两次三种 bundle gzip 均 76050/78160/78388 B，原始 Homarr 算法再次通过，200/1000 项 p95 1.887/5.159ms。修复：根 tsconfig 仅排除隔离实验目录，专用 CI 仍执行上游算法与 bundle；pointer 与 keyboard 分开以干净 document 实际执行，等待激活和两帧再按方向/提交，断言最终顺序并记录实际公告、失败截图。保留真实 CI 门槛；W1 尚未启动。

## W0 最终证据与 W1 第一切片（2026-12-11）
W0 6453ce8 已通过：Foundation 48766994729（455/455、类型/构建/application/OCI 成功；独立 AI probe HTTP403 保留），W0 48766994706/job149921131863 六组真实 Chromium pointer/keyboard、390px无横溢出、零外联；artifact16513677948（23文件、12截图）。gzip 76050/78160/78388 B，1000收藏/100当前渲染首屏中位42.4/55.8/42.1ms、JS heap 18.0/28.0/14.8MiB；Homarr 200/1000项 p95 2.253/6.927ms。仅实验切片，5次首屏、单次JS heap非RSS，Mac多标签、完整产品预算待验。选定 dnd-kit@6.3.1/sortable@10.0.0/utilities@3.2.2 + CSS Grid，Homarr c2a11834 三纯算法文件为 W2 局部复用范围（移植保留 Apache-2.0、上游来源和许可；未 vendor），Mue 仅参考。
W1 第一切片已提交：纯TS有界 workspace 模型，独立 webdeck DB/schema 固定迁移，规范化 board/folder/bookmark/receipt，owner RLS、固定 runtime role、参数化批量快照、CAS行锁、幂等收据、事务回滚及未知提交重试语义；复用既有 DatabaseSession 与 pg@8.16.3 候选，未加入生产依赖锁。新增真实PG17 CI 双连接、权限负例、回滚、重启及独立库备份恢复。尚未取得新CI，未创建用户数据库、开放API、实现认证、布局/资产/增量接口或生产生命周期。当前内部 owner 必须来自未来可信认证适配器；RLS依赖可信服务设置主体，禁止暴露任意SQL。首切片全量有界CAS替换，后续W2按需增量；当前 receipt 无自动清除，保留幂等历史，后续明确配额/保留策略。W1 必须继续验收实际PG、冻结驱动、身份与安全API，禁止提前开放网络。

W1 f44405c 实际 PG17 job149924364552：迁移、两客户端、嵌套收藏、CAS/幂等、RLS/权限负例、输入拒绝与真实回滚全部通过；pg_dump 已执行，docker restart 后旧随机映射端口 32768 返回 ECONNREFUSED，备份恢复未执行。仅修复 CI 连接就绪：每次重启/恢复重新读取 Docker 映射端口，并用真实受限 pg 客户端 SELECT 1 进行有界探测，保留原持久化/恢复断言。新 CI 待验。驱动锁 artifact16512039864。

## W1 持久化验收与认证 HTTP 候选
73e1984 四项真实 CI 全成功：Foundation48768130654（459/459、application/OCI/live成功）、W0 48768130649、Business48768130667（三业务联合及天气HTTP200、artifact16512469949）、W1 48768130643/job149925020315。PG17 实际重启映射32768→32769，受限连接重建成功，持久化与独立库 pg_dump/pg_restore 均通过；driver lock artifact16512234809。
W1 第二切片候选：独立 services/webdeck Node HTTPS 服务（继续复用同一 TS/PG 业务，不调整 LifeOS 绑定或 Worker）；核查 Better Auth 稳定 v1.7.30（MIT）官方源码/package exports，固定 pg@8.16.3。独立 auth schema、auth/runtime 分角色、显式操作者迁移及创建账户、公开注册关闭、HTTPS secure cookie、服务端会话、固定 Host/Origin、大小上限、认证 GET/POST + ETag/If-Match、CAS/幂等及状态码。实际隔离 TLS+PG CI 验收候选含双会话、跨用户、错误密码、会话撤销、CSRF、权限及拒绝注册。依赖传递锁由实际 CI 产出后冻结；尚未通过新 CI、未部署，未开放公网。单进程 rate limit；未来部署需审核备份包含 auth/schema、私有证书/配置、密码恢复及 operator orphan 账户处理。W2 UI 等认证HTTP通过后接入，禁止临时无认证入口。

W1 HTTPS 4c746ef CI48770740734/job149933910447：Better Auth 1.7.30 + pg 8.16.3 实际安装35包、npm audit 0、auth schema 迁移成功；操作者创建账户失败（原错误仅脱敏通用消息，HTTPS登录尚未执行）。定位候选为 fs/promises.readFile(0) 不支持数字文件描述符；改为有界 stdin 流读取，记录固定阶段而不泄露凭据/邮件/SQL。保留全部认证负例。同步 main567e20f 的家谱成果，PR已可合并；新CI待验。锁产物16515756972，待冻结。W2 尚未启动。

4958b67 实际 CI：W0 48770964833、PG17 48770964816、Foundation48770964828、Business48770964815 成功；HTTPS48770964832/job149934681194 认证迁移及两账户初始化成功，两个同账号登录成功，第三次成功登录前因同IP已有一次错误密码请求触发429。实际读取 Better Auth v1.7.30 rate-limiter/index.ts：sign-in 特殊规则3次/10秒。测试保留生产规则，明确断言429与Retry-After并等待真实窗口后登录第二账号；不放宽生产限流。新CI待验，W2暂未开始。

## W1 真实验收通过
W1 23ccb4e 五工作流真实成功：HTTPS48779034880/job149962300342，PG48779034913，W0 48779034898，Foundation48779034889，Business48779034906。真实 TLS/Better Auth 登录、secure cookie、3次/10秒限流与恢复、双会话共享、跨用户隔离、ETag/CAS/幂等、CSRF、注销撤销和禁注册全部通过；npm audit 0。原始认证 lock artifact16516716053 经字节核对，Git blob aa3dbb3c6d78516c584fc9421c42c066f5e13c6e（17742字节，35包）。提交锁并切换 npm ci；冻结版仍需复验。同步 main acfcc83 的家谱3D成果。W2 下一步收藏桌面，正式跨设备物理机/认证数据库备份和生产部署待验。

W2 第一批：从固定 Homarr v2.16.0 c2a11834 核对三个纯 TS 文件 SHA 与原 LICENSE，正式引入，保留来源说明；无整站依赖。新增桌面/文件夹/收藏的可共享业务操作、同容器真实 Homarr 布局排序适配、空容器安全删除及测试。待最新 CI；独立 React UI/真实浏览器接入下一切片，尚无用户入口。

W2 独立桌面第一切片候选：React19/TypeScript、dnd-kit 固定直接版本与已 vendor Homarr 核心，隔离静态构建（Next主栈不改）、同源 HTTPS 登录及持久化 API。桌面/文件夹/收藏增改删、空容器保护、文件夹内移动、拖拽排序、搜索、同步与冲突重试、右栏/移动深浅、字母图标、开源许可入口。新增固定静态资源 allowlist/CSP，真实 CI 候选包括生产构建150KiB门槛、PG HTTPS 两 Chromium context、鼠标拖拽、编辑移动、搜索、同步/重载/注销、截图及外联检查。最新CI尚未确认，UI lock待冻结；壁纸/自定义图标、导入导出、跨容器拖拽/尺寸、LifeOS嵌入、真实设备和Mac性能待后续。无生产服务或数据修改。

W2 b4714fc Foundation core job149968865847 462通过/1失败，真实 ERR_MODULE_NOT_FOUND 来自 Homarr 原始 engine.ts 无后缀 ./placement；仅将 engine.ts/types.ts 内相对导入明确为 .ts（保留 Apache许可与修改记录，算法不变）。独立 UI 专用 CI 类型/构建已通过，完整 Chromium 待验。

3554e6b 五项 CI 全成功，Foundation464/464，HTTPS48781158774/job149969642667 真实浏览器与登录、同步、拖拽、移动、刷新、注销、零外联通过；bundle gzip82837B，auth/ui audit 0。实际 artifact16521481530 下载，UI lock 21101B/42依赖条目（含平台可选）原始 blob fc1bb29dea3caa1ec927e456049898396ba7af80 精确一致，现入库，UI CI 改 npm ci，冻结版待复验。

W2 产品化数据候选：增量 migration0002 仅新增 board.wallpaper/bookmark.icon；旧记录无图片字段保持兼容、同一用户版本CAS持久化及备份。为首版限制数据成本，图标48KiB/128px、壁纸500KiB/1920×1080、全快照2MiB，静态PNG/JPEG data URL，仅格式/头部尺寸与PNG静态结构检查（不是完整解码器），客户端上传将 canvas 重编码，不接受SVG/URL抓取。JSON v1完整导出及受限 Netscape HTML 书签转换（保留两层文件夹、无HTML DOM、拒绝超限、跳过危险URL），导入全部新增桌面和重新分配ID，预览后才保存，无覆盖；HTML仅收藏层级，图片走JSON。最新CI待验，用户数据库尚未迁移。

W2 UI 产品化候选：基于用户参考的紧凑 CSS Grid、图标化网站入口、3×3 文件夹预览、右侧窄栏、按桌面自定义壁纸及半透明面板，移动端密度；上传 PNG/JPEG/WebP 后 canvas 重编码且同一PG工作区保存。编辑模式提供 JSON/HTML 导入预览（数量、跳过危险URL、追加新桌面）、导出及图片移除。新增真实 Chromium 双会话图片持久化、九图文件夹、HTML导入/JSON与HTML下载、截图、零外联验收候选。首版仍仅支持同容器拖拽、两层文件夹、总2MiB；无真实favicon自动获取/尺寸自由布局，独立模式尚未挂载LifeOS。最新CI待验，无本机或生产数据改动。

31bff9e 实际验收：Foundation 467/467、W0/PG/HTTPS均成功，HTTPS48783054664/job149976207007 真浏览器图片跨会话持久化、文件夹9图、HTML导入预览、实际JSON/HTML下载、重载注销、0外联；gzip86658B（84.6KiB），audit0，artifact16520918350。复核两锁字节与入库一致、实际三张桌面/移动截图。发现搜索按钮文字换行、文件夹面板小、测试数据过少；本轮仅UI必要修正：合并为单搜索框+收藏/网页切换，搜索按钮不换行，文件夹双列宽/3×3预览，底部许可，66收藏/6组/12根图标的高密度实际截图fixture，1280/1440及320/390；新CI尚待。壁纸为虚构渐变测试，用户壁纸不上传；实际参考中的自由尺寸、跨容器拖拽、内置小组件及正式嵌入仍待，图片总2MiB限制保留。

f93ef29 实际验收：3554e6b 五项 CI 已通过；最新 Foundation48783657942 467/467、W0 48783658184、PG48783657970、HTTPS48783658015/job149978283958、Business48783657947 全成功。认证和UI npm ci/audit0；artifact16522337282 实际下载8截图及2锁，UI fc1bb29dea3caa1ec927e456049898396ba7af80、auth aa3dbb3c6d78516c584fc9421c42c066f5e13c6e 精确相符。高密度66收藏/6文件夹/12独立入口、84.7KiB gzip、图标壁纸双会话、HTML导入预览/JSON HTML下载、真实浏览器通过。实际复核1440与390截图发现九宫格仅整体打开目录，与用户截图直接访问差距；本轮小修：浏览模式mini图标直接打开对应收藏/子目录，标题进入完整文件夹，编辑模式保持排序；按hostname稳定彩色本地fallback、保留上传图标。新增真实点击popup并拦截明确用户触发的fixture导航、9图断言及返回目录测试；其余自动请求仍0。无新依赖/数据库迁移。最新提交CI待验；W2仍待跨容器拖拽、自由尺寸、真实导入样本/图标配置与W3宿主正式挂载。

45bd772 HTTPS48784675549/job日志真实通过，artifact16523240150实际下载复核1440/390壁纸桌面，gzip87009B（85.0KiB），冻结两锁 audit0；图标直接popup已验。W2 本轮实现编辑模式文件夹/上一级明确投放区、跨容器移动（同桌面，保留原ID和尺寸，模型原子拒绝循环/深度）、卡片独立宽1–4高1–3格，指针拖动右下角/方向键调整，CSS Grid响应式逻辑跨度，移动端宽最多2格；仍采用自动排布，非任意xy自由定位。增量0003列、旧记录默认尺寸、JSON兼容、真实PG重启恢复断言及双会话真实浏览器拖入/移出/尺寸测试候选。新增依赖0；本机尚未迁移。正式宿主入口下一切片，保留HTTPS/安全门禁。新CI待验。

W2/W3 宿主入口第一切片：新增独立无数据的 webdeck.bookmarks 0.1.0 注册包，复用原安装启停卸载，左侧品牌下概览上显示有效启用入口，服务端 GET /api/webdeck/entry 复核本机与安装状态，固定操作者 LIFEOS_WEBDECK_ORIGIN HTTPS origin，正式页面可打开真实独立服务；未配置明确提示。无公网开放、无代理、无任意 iframe，保留 HTTPS/Secure/SameSite 与 XFO/CSP；当前 HTTP LifeOS + 独立 HTTPS 的完整内嵌仍未实现（后续验证安全同站HTTPS或受信宿主适配）。入口卸载不触碰独立PG，独立客户端可继续运行。新增真实宿主安装/启停/顶部入口/链接/禁止跨来源/卸载测试候选；此宿主测试只检查独立服务链接，不冒充实际跨服务嵌入。最新CI待验。

b11bbc0 五项 CI 实际成功：Foundation48786194416 470/470、W0 48786194364、PG48786194459、HTTPS48786194415、Business48786194404/job149987077456，实际安装启停入口/卸载成功，artifact16522916946 下载并复核正式入口截图。当前切片新增可选同站 HTTPS、不同 hostname 的 WebDeck /embed（精确 CSP frame-ancestors，Fetch Metadata same-site iframe；默认独立页 XFO DENY；保留 secure/Lax、原 Host/Origin/CSRF 与 PG 权限）。LifeOS 服务端配置 LIFEOS_WEBDECK_PARENT_ORIGIN + LIFEOS_WEBDECK_ORIGIN，WebDeck WEBDECK_EMBED_PARENT_ORIGIN，新增独立 loopback-only TLS shell gateway（固定 Host、同源请求、固定 loopback upstream、清除 forwarded/cookie，不改原HTTP API授权）；同一React独立页面、右侧 iframe、独立打开。两主机名须属于同一 schemeful site、DNS/hosts 指向本机、真实证书可信；HTTP继续独立打开。新增实际鼠标尺寸1列1行+第二context持久化、实际Next/PG/Chromium HTTPS嵌入登录/CRUD、host-only cookie、同站恶意frame CSP阻断、停用卸载边界等专项候选；新 CI 尚未通过。无新依赖、无数据库迁移。物理设备、真实用户配置和自由xy仍待验。

### 本机可选 HTTPS 内嵌启动候选
- 配置两个由你控制且同站的不同本机 DNS 名称，例如 lifeos.webdeck.test、deck.webdeck.test（hosts 均指向 127.0.0.1，仅示例；为两名称配置可信证书）。LifeOS 仍通过原 `pnpm start` 运行本机 HTTP，WebDeck 按原 HTTPS 环境启动。LifeOS 启动前设置 `LIFEOS_WEBDECK_ORIGIN=https://deck.webdeck.test:3443` 和 `LIFEOS_WEBDECK_PARENT_ORIGIN=https://lifeos.webdeck.test:3444`。WebDeck 设置对应 `WEBDECK_ORIGIN` 和 `WEBDECK_EMBED_PARENT_ORIGIN`。TLS gateway 使用相同 LifeOS env、`LIFEOS_HTTPS_KEY`/`LIFEOS_HTTPS_CERT`、相同 `LIFEOS_SHELL_PORT`，执行 `node --experimental-strip-types scripts/webdeck-shell-https.mjs`。仅本机回环监听，原 HTTP 入口保留，不直接对公网开放 LifeOS。
- 用 HTTPS LifeOS 地址进入已启用的网页收藏。独立 HTTPS WebDeck 保持可访问。HTTPS gateway 不代理 WebDeck 数据或凭证；不配置 parent 时继续独立打开。浏览器必须信任证书，不应关闭证书验证。其它插件在 HTTPS shell 下的混合内容兼容性仍待验；HTTP shell 原有模式保持。

嵌入候选浏览器验收统一使用真实 Chromium 请求（浏览器 host-resolver 映射仅 fixture；Node Playwright APIRequestContext 不继承该 DNS）。独立页拒绝 iframe/header、直接 /embed 拒绝及恶意 sibling 对宿主 API 的真实跨源请求均通过浏览器发起，保留安全断言，最新 CI 待验。

79bd00d 最终五项CI实际成功，Foundation471/471、HTTPS48788167219/job149993849864 完整安全内嵌与真实鼠标 resize、artifact16524601945已复核；Business48788167179 attempt2/job149996386057 原插件及天气HTTP200，首次503系瞬时失败，未改验收。合并前发现原静态报告 frame-ancestors 仅HTTP shell，HTTPS宿主必然被拒；仅添加显式配置且验证过的精确HTTPS父origin（保持原HTTP、独立静态origin、sandbox、script/connect/form限制）。新增三插件真实HTTPS Chromium回归：静态报告、AI历史/收件箱/任务、网络预览取消、虚构家谱创建编辑与3D、启停、恶意同站来源拒绝及截图。实际新CI待验；不开发新业务、不加依赖/迁移。正式本机证书/DNS/数据库部署待执行，停止新增功能。


### P0 内置插件交付候选（2026-12-12）
- 固定 main 1a212a0，#123 已合并。复用业务插件引导、原本机请求门禁、SDK packDirectory 与事务安装；网页收藏固定可信源码目录一键安装，默认停用，原上传安装及独立数据库保留。
- 新真实 Chromium 候选覆盖一键安装、拒绝任意 ID/路径和跨源、启停入口、重复安装拒绝、手工上传回归、保留数据卸载。当前执行环境 GitHub DNS 不通，未运行构建、测试或用户本机部署，等待实际 CI。
- 其余业务包需要授权采集、网络探测或私人数据/生成依赖，继续原显式流程。现有 Supervisor 只允许安装新 ID 和受限同清单刷新；通用安全升级、依赖检查、独立 PG/TLS 初始化及服务生命周期未完成。禁止覆盖安装、自动读取凭据、降低 HTTPS/认证门禁或删除数据库。

### P0 #126 第二轮：有界版本更新与首次数据库初始化
- #126 旧 head cef6245 已由其他操作合并 a95d667；Foundation 473/473，application 旧空态文案断言失败、live probe 外部403，Business 查询时仍运行。本轮独立分支保留后续修复，待新 PR 验收。
- 内置 0.1.0→0.1.1 仅相同载荷与清单契约的原子收据更新，沿用原锁及目录图检查，校验 package SHA/activation token、拒绝依赖/资源/业务目录，保留启用状态与独立数据库。通用内容升级仍关闭。
- 操作者预建专用 PG17 webdeck 空库、独立低权限 NOINHERIT runtime 角色及 CONNECT、撤销 PUBLIC 和 runtime 对 public schema 的权限。私有 shell 设置三个 WEBDECK_*_DATABASE_URL，安装冻结依赖后运行 `npm run --prefix services/webdeck initialize -- check`，然后明确执行 `npm run --prefix services/webdeck initialize -- initialize-empty`。仅空库、DB owner、PG17；固定三迁移同一事务，创建空 auth schema，已有 schema 或 public 对象拒绝。随后原 provision migrate、create-user 和 HTTPS，运行时禁止携带 admin URL。现有数据库迁移与服务管理待交付；新初始化 CLI 未接入实际新 PG CI，未在用户环境执行。

### P0 #127/#128 联合验收候选
- #127 3e7e04c 五项 CI 全过，但旧 HTTPS workflow 直接执行 SQL，未验证 initialize CLI；33f1cc0 将真实 PG17 fixture 改为先 check / initialize-empty / 重复初始化拒绝，再运行既有 HTTPS 与实际 Chromium。新 CI 待验。
- #128 1933d80 Foundation application 因旧空态文案断言失败（job 150204383266）；已在 #127 修复。本联合候选双亲整合 #127 的全部更新和 #128 导航/测试，保留升级、卸载、认证与数据保护；新 CI 待验。未访问用户 Mac，未初始化真实数据库、启动生产服务或进行本机验收。

### P0 注册包回滚候选
- P0：基于 #128 479bf77 独立堆叠，#127 33f1cc0 实际 HTTPS job150205510817 完成 PG17 check、initialize-empty、重复拒绝、原登录及 Chromium。核对 main a95d667 的 0.1.0 与 0.1.1 注册包 HTML Git blob 均为 e2210d541653ac49a60c86c5c997ca65c18bd77f，清单仅版本变化。候选新增固定 0.1.1→0.1.0 注册元数据回滚，双锁、token、方向专属摘要、graph、相同载荷、无依赖/业务目录和原子收据，保留启用状态；增加 UI 与真实 Chromium 断言。仅注册包，不回滚独立服务代码、数据库 schema 或业务数据。新 CI 未执行确认，保持 Draft；#127/#128 优先验收合并，之后 retarget 本 PR；通用内容升级、环境检查和服务生命周期仍待完成。

### P0 可信目录与服务生命周期候选
- P0：#129 5801e41 的 Foundation 474/474、Business 48849029605 实际注册回滚/重新升级及 HTTPS 三插件回归通过，合并 main 0ee82f4。新候选增加可信固定目录（仅 WebDeck 可直接安装，其余三个明确操作者生成），由 LifeOS 启动器显式 opt-in 管理固定 WebDeck HTTPS 子进程；仅 IPC 所属子进程，随机凭证回环控制面、固定命令、禁止任意 PID/URL/路径、子进程最小环境且不传 admin URL，真实数据库角色/schema 读取健康、启动/停止/异常及重启状态；保持独立运行和既有认证。注册启用与服务状态分开；停用入口不自动停止独立服务。新增核心和既有真实 PG17/HTTPS Chromium 生命周期回归候选，尚未执行确认；本机真实部署、完整内容升级和自动化依赖安装仍待。
- 操作者私有 shell 设置 LIFEOS_WEBDECK_MANAGED=1、匹配 LIFEOS_WEBDECK_ORIGIN/WEBDECK_ORIGIN、运行角色 URL、TLS key/cert、认证 secret（不得设置到公开仓库）；先执行冻结依赖安装、UI 构建、初始化与显式账户 provision，再启动 LifeOS。托管仅回环绑定和非特权端口，关闭 LifeOS 时停止其所属服务；独立服务不受管理器控制。

- 补强候选：托管启动前核对冻结直接依赖版本、UI 构建、TLS 文件可读性、固定专用数据库 URL/角色及 Node 版本；控制面严格字节长度校验、重复停止不延长退出窗口。真实 Chromium 新增未安装启动/跨源/任意字段拒绝、占用端口的独立服务保护。新 CI 待验。

## 2026-12-12 · P0 联合验收续接
- #131 已合并 b8d7578：标准插件是最终交付形态，现有服务仅作安全迁移兼容层。A 7a8784f Foundation 475/475、Family、真实 PG17/HTTPS/Chromium 服务启停重启与数据保留成功；Business 48850837396 job150215495888 达15分钟作业上限取消，日志证明前三业务安装及 AI 收件箱通过，下一网络专项未结束，具体卡点尚未证实。B #132 2986167 核心476/476、Family、HTTPS通过，Business待；C #133 e1ded32 四项工作流均通过，Business job150223434005 实际网络/家谱/WebDeck回滚/HTTPS三插件和天气通过，部署预检和锁竞争修复通过。新主线联合CI仍待。P0：A→B→C 顺序集成，保护数据与认证；暂停新增功能与独立产品扩展。
