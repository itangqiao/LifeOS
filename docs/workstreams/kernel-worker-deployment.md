# AI 情报定时 Worker · 本机部署

状态：正式前台启动入口、冻结依赖与完整日报集成候选。默认关闭；不会随 Shell 自动启动、不会自行安装 PostgreSQL 或依赖。仅可信本机单用户。现有任务语义、安装实例与撤销门禁继续使用，未开放公网、远程 DB 或插件数据库授权。

## 1. 准备独立依赖

由集成窗口核准 `intelligence-worker-resolved-lock` CI 产物的完整传递依赖、许可证、安全结果及完整性后，放入独立私有目录（0700）。将 `workers/intelligence-scheduler/package.json` 与该版本对应的 `package-lock.json` 放在同一目录，使用 `npm ci --ignore-scripts`，不要使用未审查的浮动版本。当前根 pnpm lock 未修改；候选 lock 仍需正式接收，未提供生产自动安装脚本。Node 22.16+。

## 2. 准备专用本机 PostgreSQL 17

由数据库管理员创建独立数据库 `lifeos_queue`（归管理员所有）及专用 LOGIN role `lifeos_queue`，禁止超级用户、建库、建角色、复制、绕过 RLS 和任何角色成员关系。只授予该库 CONNECT/CREATE 以及身份核查所需的 `pg_catalog.pg_control_system()` EXECUTE；撤销 PUBLIC 数据库访问及 public schema 的不必要权限。队列 schema 固定 `lifeos_jobs`，不能复用于其他 LifeOS 安装或业务数据库。

使用 PostgreSQL 本机 Unix socket 和 peer 身份认证（必要时配置 pg_ident 映射实际运行 Shell 的 Unix 用户），拒绝 TCP 和未授权用户；具体 pg_hba.conf 由数据库管理员检查并重新加载。Worker 不接收密码、连接 URL、任意 SQL 或环境 PG 参数。Socket 文件与服务器由可信宿主管理员控制。CI 使用临时网络隔离容器的本地 socket fixture，不能替代生产 peer 认证验收。

管理员可在专用数据库查询：

```sql
SELECT oid::text, (pg_control_system()).system_identifier::text
FROM pg_database WHERE datname = 'lifeos_queue';
```

## 3. 私有配置与显式授权

将配置保存为实际账号拥有的绝对路径普通文件，权限 0600。三个目录必须独立、绝对、规范化；插件 store 与已启动 Shell 完全相同，store 和依赖目录权限 0700。示例字段（路径及身份值需替换为实际结果）：

```json
{
  "schema": 1,
  "pluginRoot": "/home/operator/lifeos/.lifeos/plugin-store",
  "dependencyDirectory": "/home/operator/lifeos-worker-deps",
  "socketDirectory": "/run/postgresql",
  "port": 5432,
  "databaseOid": "12345",
  "systemIdentifier": "1234567890123456789"
}
```

先安装并启用 AI 情报插件。从 LifeOS 仓库根目录执行：

```sh
export LIFEOS_PLUGIN_HOME=/home/operator/lifeos/.lifeos/plugin-store
node --experimental-strip-types scripts/kernel-task.ts schedule-preview
# 将真实 revision 带入下一条命令，明确批准每日 08:00 采集、归档、日报、收件箱及页面刷新：
node --experimental-strip-types scripts/kernel-task.ts schedule-approve '<revision>' --confirm-daily-report-and-inbox
node --experimental-strip-types scripts/kernel-intelligence-worker.mjs check /home/operator/lifeos-worker.json
node --experimental-strip-types scripts/kernel-intelligence-worker.mjs run /home/operator/lifeos-worker.json --confirm-local-worker
```

旧 refresh 授权保持原范围；完整日报必须先撤销旧授权，再显式批准。Worker 在前台输出 running 且 scope 为 daily-local-inbox 后才完成日报调度启动；使用 Ctrl+C/SIGTERM 优雅停止。可使用 systemd 用户服务或已有进程管理器托管同一命令（同一 Unix 账号、WorkingDirectory 为仓库根目录、绝对 Node 路径，暂不配置自动重启）。同一 store 独立 worker 锁禁止重复进程。正常停止保留定时定义，重启后复核授权。每天北京时间 08:00–08:59 最多一次 claim；不会补跑错过的日期或自动重试未知结果。任务中心继续读取同一业务收据。

## 4. 停止授权与运维

```sh
node --experimental-strip-types scripts/kernel-task.ts schedule-status
node --experimental-strip-types scripts/kernel-task.ts schedule-revoke '<grantId>' --confirm-revoke-schedule
# Worker 已停止时，显式核对并移除失效定时定义：
node --experimental-strip-types scripts/kernel-intelligence-worker.mjs reconcile /home/operator/lifeos-worker.json --confirm-local-worker
```

撤销成功后，现有 publication gate 禁止后续发布；运行中的网络请求可能结束。Worker 观察到撤销时停止并尝试移除定时定义。数据库故障或锁歧义会保守退出，不发放新授权。崩溃遗留 `.worker-lock` 必须由操作者核实旧进程及所有写入者已退出后处理，禁止盲删。任务记录、队列与业务数据默认保留；不要用 DROP DATABASE 或删除目录作为常规卸载。暂未提供多用户认证、用户生产环境自动部署、外部通知及锁自动恢复。恢复/重装后须重新审批。正式启用前确认数据库备份、依赖锁及实际用户环境。

I-28：#87/#89 完整日报已合并，416/416 与真实 PG17 全链路成功；私有 .kernel-daily 保留归档、报告及入箱。#86/#88 原实际子进程生命周期通过但 CI sticky socket 清理失败；本候选保留其原提交，修复仅两个固定测试 socket 的清理，统一冻结依赖，绑定启动 grantId，未知停止保留锁。运行 node workers/intelligence-scheduler/check-lock.mjs，复制冻结 package.json 和 package-lock.json 至私有 0700 目录后 npm ci --ignore-scripts。最终 CI 待验，用户环境未部署。
