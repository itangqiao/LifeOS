# 环境搭建

## WebDeck 正式本机部署

仅限可信本机回环部署。**拉取代码不会创建数据库、安装插件或启动服务。** 先判断属于哪条路径：

- **已有专库和账号**：走[升级流程](#升级已有实例)，先验证备份可恢复，沿用原身份和数据。
- **首次使用**：按下面四关逐项确认。没有旧账号、没有收藏或没看到侧栏入口，都不能证明目标库为空。
- **不清楚库指向、已有对象来源或备份状态**：先停。核对实例、库名、所有者及已有 schema，不清库、不覆盖、不试跑初始化。

### 首次使用

1. **HTTPS**：按下方第 3、4 步准备冻结依赖和统一宿主配置。确认主机名解析到回环地址、证书匹配且浏览器信任。不要以普通 HTTP 或跳过证书校验替代。
2. **专库与身份**：使用独立 PostgreSQL 17 `webdeck` 库，不能复用 Worker 队列库。业务和认证分别用第 4 步的最小权限角色；管理员连接仅供离线操作。新建库或角色、初始化、迁移和创建首账号均会写入，须先确认目标及授权。
   - [空库检查](../plugins/webdeck/runtime/initialize.mjs)的 `check` 模式会持有事务锁后回滚，仅用于已确认的新专库；不是运行时就绪检查。仅检查通过且明确获准时，才可用 `initialize-empty` 初始化。
   - [认证工具](../plugins/webdeck/runtime/provision.mjs)的 `migrate` 和 `create-user` 分别处理认证迁移和账号创建，不是普通拉取步骤。失败先核对已有状态，不自动重建账号。
3. **安装与启用**：在已初始化的库上单独运行 `npm run --prefix plugins/webdeck/runtime check:deployment`。[只读预检](../plugins/webdeck/runtime/check-deployment.mjs)不启动服务。通过后再按下方第 5 步构建、启动宿主。打开统一 HTTPS 地址 → 插件管理 → 安装与管理 → 网页收藏。未安装时从内置目录安装，已安装则核对有效启用状态，无需重装。
4. **验证就绪**：安装、启用和启动是不同操作。先看服务状态；未启动时经授权点击「启动网页收藏服务」。确认「服务运行中」后，从侧栏进入并验证登录。若只做只读检查，到查看当前状态为止，不启动、不登录、不新增测试收藏。

### 升级已有实例

1. 确认当前仓库分支、未提交文件和已有启动进程；备份原私有插件存储、WebDeck 专用 PostgreSQL 17 数据库（含 auth 与业务 schema）及原私有配置、证书和密钥，确认备份可恢复。不要清空数据库、删除插件存储或覆盖本地改动。确认旧进程所属后正常停止；不要按端口盲杀其他进程。
2. 在干净的本机 main 工作区执行 `git pull --ff-only origin main`。存在本地分叉或未提交改动时停止同步，先保留并协调。
3. 安装冻结依赖（Node >=22.16.0、pnpm 10.11.0）：

```bash
pnpm install --frozen-lockfile
npm ci --prefix plugins/webdeck/runtime
```

4. 在操作者私有 shell 中配置下列环境变量。地址和证书路径按本机实际情况填写，切勿将真实凭据提交 Git 或输出到共享日志。

| 变量 | 要求 |
|---|---|
| LIFEOS_HTTPS_ORIGIN | 规范 HTTPS origin（例如 https://localhost:3444，末尾无斜杠）；端口 >=1024 且不同于内部 Shell 和 3001 |
| LIFEOS_HTTPS_KEY / LIFEOS_HTTPS_CERT | 对应该主机名的有效 PEM 私钥和证书，浏览器须正常信任；私钥保持私有 |
| LIFEOS_SHELL_PORT | 保留已有内部 Shell 端口（默认 43127，若占用可选其他空闲端口）；不能为 3001 |
| LIFEOS_PLUGIN_HOME | 保留已有私有插件存储路径（默认 .lifeos/plugin-store） |
| WEBDECK_DATABASE_URL | 原 webdeck 专用库的 webdeck_runtime 连接 URL |
| WEBDECK_AUTH_DATABASE_URL | 原 webdeck 专用库的 webdeck_auth_runtime 连接 URL |
| WEBDECK_AUTH_SECRET | 保留原认证 secret，至少 32 字符 |

数据库 URL 须为 postgres/postgresql、路径 /webdeck、相应专用低权限角色、无 query/hash。管理员 URL 不进入生产启动配置。旧 WEBDECK_ORIGIN、WEBDECK_TLS_*、WEBDECK_EMBED_PARENT_ORIGIN、LIFEOS_WEBDECK_ORIGIN/PARENT_ORIGIN/MANAGED/NATIVE 已退出生产入口；移除旧入口配置，保留原数据库和认证变量。证书必须匹配选定的主机名，DNS/hosts 必须指向 127.0.0.1。不要禁用 TLS 校验。

5. 只读预检成功后构建并启动：

```bash
npm run --prefix plugins/webdeck/runtime check:deployment &&
pnpm build &&
pnpm start
```

预检检查 TLS key/cert、有效期、hostname、端口规则、专用 PG17 角色和既有 schema；不初始化、迁移、创建账号或启动监听。浏览器信任、DNS 和端口占用需实际验证。已初始化数据库绝不执行 initialize-empty。预检失败按实际原因修复；禁止降级角色、绕过认证或重建数据。

6. 浏览器打开配置的 LIFEOS_HTTPS_ORIGIN，进入插件中心：确认 WebDeck（webdeck.bookmarks）已安装且有效启用；未安装时使用可信内置目录安装，保留旧数据。点击「启动网页收藏服务」，等实际状态显示「服务运行中」，从侧栏打开网页收藏。原账号在新 origin 重新登录，旧 Cookie 不迁移；保持原 owner 身份和全部收藏。
7. 实际验证已有收藏读取、必要时创建并删除明确测试收藏、刷新/双页面同步、搜索与导航、其他三个插件可访问；验证正常停止/启动及停用门禁（仅在用户允许的使用窗口执行）。默认保留数据，禁止以真实个人库测试清除、初始化或重装破坏性路径。记录脱敏日志、截图、commit、运行状态与实际结果。
8. 出现启动或认证失败时停止本次切换，保留原数据/备份/私有配置，按已记录版本和兼容性方案回退；不自动回滚数据库。普通 HTTP Shell 仍可用于其他插件的本机开发，WebDeck 正式认证通过统一 HTTPS 入口。

当前代码与自动化验收证据：#137 完成原生宿主、统一 HTTPS、插件生命周期与真实 fixture 浏览器验收；#142（合并提交 `fb731cd`）将 Better Auth/PG17 运行依赖、初始化/迁移/只读预检和 HTTPS/PG smoke 全部归属 `plugins/webdeck/runtime/`，删除旧 `services/webdeck/`。#142 的 Foundation、WebDeck HTTPS、PG17 隔离和 Business Apps/Chromium 四组 PR CI 全部通过。合并后主线 Foundation CI `48892649076` 的 application、core、OCI 通过；独立 AI 情报实时来源探测因外部官方来源返回 403 失败，与 WebDeck 无关。CI 浏览器使用隔离 fixture 账号和数据库；个人 Mac、真实账号及收藏仍待本机验收。

## 普通本机开发
- Node.js >=22.16；pnpm 10.11.0（可通过 Corepack 或已安装的 pnpm 使用）。
- `pnpm install --frozen-lockfile`、`pnpm dev`，打开 http://127.0.0.1:43127。静态预览继续使用回环端口 3001。
- 43127 被占用时，运行 `LIFEOS_SHELL_PORT=43129 pnpm dev` 并打开 http://127.0.0.1:43129。生产构建使用同样的变量运行 `pnpm start`。分开调试时运行 `LIFEOS_SHELL_PORT=43129 pnpm dev:shell` 和 `LIFEOS_SHELL_PORT=43129 pnpm plugin:serve`。两个进程应共享同一插件存储，独立预览服务固定监听 3001。
- `pnpm test` 使用 Node 内置测试运行器；`pnpm typecheck` 与 `pnpm build` 依赖安装成功后执行。
- 数据默认在 .lifeos/modules.json，可通过 LIFEOS_DATA_DIR 指定。不要把目录或真实日志提交到 Git。测试使用临时目录。
- pnpm-lock.yaml 已从成功 CI 的 artifact 对应日志导入（SHA-256：be101146458b66b046803b1daabbc90f97ec04d952778ce8dcbe59eca2f24f88）。本地及 CI 均使用 frozen 安装。依赖更新须同步提交锁文件。
- 原压缩包 12 项测试在 Node 22.16 本地通过；此导入分支的 UI 及存储适配有调整，已由 CI 48557717334、48558193101 确认核心测试、类型、生产构建和 HTTP smoke；锁定依赖后 CI 48558465434 全部通过，PR #2 已合并。
- 普通 Shell 仍仅可信回环访问，不能作为公网认证入口。WebDeck 专用认证与 PG17 已接入统一 HTTPS，见下节。禁止将 Shell 对外暴露。

- SDK workspace 包无额外依赖；使用 `pnpm plugin:validate plugins/example/manifest.json` 检查示例声明。PR #3 frozen CI 48559152218 已通过。

- 插件开发命令见 docs/PLUGIN_SPEC.md；新增命令使用现有 Node 运行环境，无额外依赖。*.lifeos-plugin 默认忽略，避免把运行包及业务文件提交到公开仓库。

- 文件 Supervisor 使用 LIFEOS_PLUGIN_HOME（默认 .lifeos/plugin-store）；该目录必须本机用户独占并排除 Git。命令及手动故障恢复见 docs/SUPERVISOR.md。当前不支持公网部署。

- 文件事务已增加持久化 journal；遗留 .lock 必须确认无活跃持有者并备份后人工解除，下一次 CLI 操作恢复已知事务。见 docs/SUPERVISOR.md；PR #5 CI 48561274191 通过。

- 开发分支提供 http://127.0.0.1:43127/plugins（文件管理 UI）；与 CLI 共用 LIFEOS_PLUGIN_HOME，不需要额外依赖。仅本地回环，禁止公网及反代。

- PR #6 本机 Web 管理 CI 已通过。静态启停状态保存在既有私有插件收据中；旧记录默认停用。CI 独立安装固定版本 Playwright 1.56.1 与 Chromium，应用依赖和锁文件不变；首次浏览器 CI 待确认。

- CI 固定 Ubuntu 24.04，避免 ubuntu-latest 漂移破坏固定 Playwright 1.56.1。应用依赖锁文件不变，核心仍使用 node:test；浏览器测试需相应 Chromium 环境。

- PR #7 Chromium CI 48564578423 已通过。第十一轮开发分支提供独立静态预览：主应用 `pnpm dev`（127.0.0.1:3000），另一个终端 `pnpm plugin:serve`（127.0.0.1:3001）。两个进程需同一工作目录或同一 LIFEOS_PLUGIN_HOME；端口固定且占用时退出。仅可信本机，禁止反向代理和公网部署。测试依赖不变。

- 第十三轮开发分支：`pnpm dev` 自动启动 3000/3001；`pnpm build && pnpm start` 启动生产构建及静态来源。Ctrl+C 联动停止；端口占用时退出，先停止已有服务。单独调试使用 `pnpm dev:shell` 或 `pnpm start:shell` 加 `pnpm plugin:serve`。共享同一 LIFEOS_PLUGIN_HOME；固定端口和健康匹配，无新增应用依赖。新 CI 待确认。

- PR #9 统一启动 CI 已通过。第十五轮 OCI 实验可选，需要本机 Docker CLI 和可访问 Unix socket、可信预拉取 digest 镜像；不属于默认 pnpm dev/start 依赖。Linux 默认 /usr/bin/docker 与 /var/run/docker.sock，其他本机环境使用 LIFEOS_DOCKER_BIN/LIFEOS_DOCKER_SOCKET 绝对路径。详见 Supervisor；真实 CI 待确认。

- OCI 实验收据默认 .lifeos/runtime-runs（LIFEOS_RUNTIME_HOME 可覆盖）；仅私有本机数据，不得提交。运行 list / recover 子命令见 Supervisor；显式恢复必须使用相同 daemon。新 CI 待确认。

- 第十八轮实验需要预先执行 approve 子命令；LIFEOS_APPROVAL_HOME 默认 .lifeos/runtime-approvals，目录保持私有，禁止提交。原 manifest/approval JSON 和 --confirm-local-experiment 仍保留，新增持久化匹配门槛。详情见 Supervisor，新 CI 待确认。

- 第二十一轮 managed CLI 使用 LIFEOS_MANAGED_HOME（默认 .lifeos/managed-tools）及原 approval/runtime home；保持私有。需可信预拉取 digest 镜像、Linux cgroup v2 与 Docker 默认 seccomp/resource controls。安装与执行均重新验证，现阶段不自动拉取或删除镜像。见 Supervisor，CI 待确认。

- 可选 AI 情报包：`pnpm ai:intelligence .lifeos/exports/ai-intelligence-YYYYMMDD.lifeos-plugin`，需要本机能访问公开 GitHub API，无需密钥。输出文件存在时拒绝覆盖，生成后通过插件中心安装；无新增依赖。详见业务插件 README，新 CI 待确认。

- AI 情报已安装并启用后可运行 `pnpm ai:intelligence:refresh --confirm-local-refresh`（开发分支待 CI）；无需重新安装，无新增依赖。全部官方请求成功才替换页面，失败保留现有快照。刷新浏览器重新查看。
