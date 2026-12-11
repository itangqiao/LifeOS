# 本机每日情报 Worker（受限部署候选）

仅可信单用户本机；保留 Next.js loopback，专用 PostgreSQL17 仅监听 127.0.0.1，不复用业务数据库。pg-boss 12.41.0 / pg 8.23.1 及传递依赖使用 CI 实际 lockfile（artifact16450787951，ZIP SHA256 fe46ea7867d88113cc73b6a08fd1f7e315f71823ca37fe223a941bae1513b674）。服务独立 npm ci，不改根 pnpm lock。部署前检查 npm audit 与镜像安全，生产环境可将 postgres:17-alpine 固定为已验证 digest。

## 显式启用（仓库根目录）
1. 已安装且有效启用 ai.intelligence。设置 LIFEOS_PLUGIN_HOME 为同一私有真实路径（0700，非 symlink）；没有授权时 worker 拒绝启动。
2. 在 .lifeos/queue-secrets（0700）用 umask 077 和 openssl rand -hex 32 分别生成 admin、worker 密码文件（0600），禁止提交或打印。导出 LIFEOS_QUEUE_ADMIN_PASSWORD_FILE、LIFEOS_QUEUE_PASSWORD_FILE 为绝对路径，默认 LIFEOS_QUEUE_PORT=54329。
3. docker compose -f services/intelligence-scheduler/compose.yaml up -d。仅新建专用卷执行初始化；旧卷不得清空或覆盖，角色和连接由 worker 预检。等待数据库可连接。
4. npm ci --prefix services/intelligence-scheduler --ignore-scripts；npm audit --prefix services/intelligence-scheduler --omit=dev --audit-level=high。
5. node --experimental-strip-types scripts/kernel-task.ts schedule-preview 获取 revision；已有 refresh 授权必须显式 schedule-revoke <grantId> --confirm-revoke-schedule，再 node --experimental-strip-types scripts/kernel-task.ts schedule-approve <revision> --confirm-daily-report-and-inbox。旧授权不会自动扩权。
6. 在仓库根目录以前台方式 node --experimental-strip-types services/intelligence-scheduler/worker.mjs --confirm-local-daily-worker。待输出 ready。独立进程需持续运行；每日北京时间08:00，08:00–08:59每日一次，不补跑、不自动重试。

## 运行和恢复
- 任务中心显示同一权威收据及日报摘要；固定目录 LIFEOS_PLUGIN_HOME/.kernel-daily 保留 product-history、membership-history、reports、inbox。它是 Kernel 私有保留档案，插件停用/卸载不会自动清除。只读历史及离线补投复用原 A 模块 CLI；不发送外部通知。
- 先采集，再在授权锁内进入发布，保存现有日报、归档、入箱，再以原 CAS 刷新已安装页面。档案与页面非跨文件原子事务；报告或入箱部分失败、CAS 竞争及未知结果保留证据并标为未确认，消耗当日 claim，禁止盲目重跑。显式取消在发布前有效；已开始网络请求可能继续。
- schedule-status 查看 grant；schedule-revoke 显式撤销，worker 观察撤销并停止、移除 cron。Ctrl-C / SIGTERM 正常停止并保留数据库卷，重启须显式启动；停用/重装使旧 revision 失效。数据库连接中断或未知清理需检查真实进程与队列，不自动清除 .kernel-daily-worker.lock 或原任务锁。不要用 compose down -v。跨主机运行不支持。
- 本机单用户权限边界，禁止公网/反向代理暴露、共享数据库或复用管理员账户。当前候选以隔离 CI 验收为准；用户环境未部署。
