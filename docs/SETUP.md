# 环境搭建

## 原型
- Node.js >=22.16；pnpm 10.11.0（可通过 Corepack 或已安装的 pnpm 使用）。
- `pnpm install --frozen-lockfile`、`pnpm dev`，打开 http://127.0.0.1:3000。
- 3000 被占用时，运行 `LIFEOS_SHELL_PORT=3002 pnpm dev` 并打开 http://127.0.0.1:3002。生产构建使用同样的变量运行 `pnpm start`。分开调试时分别运行 `pnpm dev:shell --port 3002` 和 `LIFEOS_SHELL_PORT=3002 pnpm plugin:serve`。两个进程应共享同一插件存储，独立预览服务固定监听 3001。
- `pnpm test` 使用 Node 内置测试运行器；`pnpm typecheck` 与 `pnpm build` 依赖安装成功后执行。
- 数据默认在 .lifeos/modules.json，可通过 LIFEOS_DATA_DIR 指定。不要把目录或真实日志提交到 Git。测试使用临时目录。
- pnpm-lock.yaml 已从成功 CI 的 artifact 对应日志导入（SHA-256：be101146458b66b046803b1daabbc90f97ec04d952778ce8dcbe59eca2f24f88）。本地及 CI 均使用 frozen 安装。依赖更新须同步提交锁文件。
- 原压缩包 12 项测试在 Node 22.16 本地通过；此导入分支的 UI 及存储适配有调整，已由 CI 48557717334、48558193101 确认核心测试、类型、生产构建和 HTTP smoke；锁定依赖后 CI 48558465434 全部通过，PR #2 已合并。
- 尚无认证；只允许回环访问，不应配置反向代理或绑定公网。PostgreSQL 与 Docker 部署后续实现。

- SDK workspace 包无额外依赖；使用 `pnpm plugin:validate plugins/example/manifest.json` 检查示例声明。PR #3 frozen CI 48559152218 已通过。

- 插件开发命令见 docs/PLUGIN_SPEC.md；新增命令使用现有 Node 运行环境，无额外依赖。*.lifeos-plugin 默认忽略，避免把运行包及业务文件提交到公开仓库。

- 文件 Supervisor 使用 LIFEOS_PLUGIN_HOME（默认 .lifeos/plugin-store）；该目录必须本机用户独占并排除 Git。命令及手动故障恢复见 docs/SUPERVISOR.md。当前不支持公网部署。

- 文件事务已增加持久化 journal；遗留 .lock 必须确认无活跃持有者并备份后人工解除，下一次 CLI 操作恢复已知事务。见 docs/SUPERVISOR.md；PR #5 CI 48561274191 通过。

- 开发分支提供 http://127.0.0.1:3000/plugins（文件管理 UI）；与 CLI 共用 LIFEOS_PLUGIN_HOME，不需要额外依赖。仅本地回环，禁止公网及反代。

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
