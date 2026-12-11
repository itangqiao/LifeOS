# AI 情报定时刷新 Worker（P0/P1，I-28）

基线 main 9e14eac。#83 2dd7c4d 已合并8fb6e17；#85 758feb2 已合并9e14eac。#84 56a60e4 的实际独立 PG17/cron 交叉验收48633705021、Foundation48633704771 证据已由 I-27 保留，继续独立 Draft，不合并重复实现。#60 暂停。

本切片采用独立 tools/intelligence-scheduler npm package（根 pnpm 不变），pg-boss 12.41.0 与 pg 8.23.1 锁定。传递依赖来自 main 48634937216 实际生成的 artifact 16450102653，根包名及 pg 直接依赖声明调整，24 个已解析包的版本、完整性及许可元数据沿用实际锁；CI npm ci、许可 allowlist、npm audit 高危门禁。未取得新 CI 前不宣称冻结安装或安全审查通过；许可证元数据审查不替代分发时的 NOTICE/实际许可义务。

## 本机使用（CI 通过后，操作者显式启用）

仅独立可信本机 PostgreSQL 17 实例，loopback；独立数据库和角色均为 lifeos_scheduler，固定 schema lifeos_jobs。管理员创建专用数据库与非超级用户角色（NO CREATEDB/CREATEROLE/REPLICATION/BYPASSRLS、无角色成员关系），只在专用数据库授予 CONNECT/CREATE；不复用生产业务数据库。实例必须隔离其他业务数据、限制本机访问、启用密码认证。运行角色拥有其专用队列 schema 的 DDL，以便 pg-boss 安装/迁移；升级前备份，未来可按实际需要分离迁移角色。禁止共享数据库、远程 host、任意 DSN、公开端口或自动开机部署。

在仓库根执行：
```sh
npm ci --prefix tools/intelligence-scheduler --ignore-scripts
npm audit --prefix tools/intelligence-scheduler --omit=dev --audit-level=high
export LIFEOS_PLUGIN_HOME="$PWD/.lifeos/plugin-store"
export LIFEOS_MANAGED_HOME="$PWD/.lifeos/managed-tools"
export LIFEOS_RUNTIME_HOME="$PWD/.lifeos/runtime-runs"
export LIFEOS_APPROVAL_HOME="$PWD/.lifeos/approvals"
node --experimental-strip-types scripts/kernel-task.ts schedule-preview
# 人工检查 revision 后才授权
node --experimental-strip-types scripts/kernel-task.ts schedule-approve <revision> --confirm-daily-refresh
# 通过安全的本机秘密注入设置 LIFEOS_SCHEDULER_PASSWORD，勿写仓库或命令历史
node --experimental-strip-types tools/intelligence-scheduler/worker.mjs --confirm-local-refresh-worker
```
端口默认5432，可用 LIFEOS_SCHEDULER_PORT 覆盖；同一专用队列数据库只启动一个 Worker。Ctrl-C/SIGTERM 停止并尝试移除固定 schedule，已开始的业务仍由原任务发布门禁与取消语义控制。撤销：kernel-task.ts schedule-revoke <grantId> --confirm-revoke-schedule；持续 grant 变化触发 Worker 停止，重启须再次核对授权；错过不补跑、不盲重试。执行记录使用现有任务中心，队列状态不作为业务结果。异常中断/锁残留先核查实际进程与业务收据，禁止删除未知锁或重放当天。

P0：新 workflow 冻结安装/审计、实际专用 PG17 Worker 无授权空闲、授权启动、SIGTERM、重启、撤销退出；原 #83 实际业务任务验收保持。P1：正式日报仍须扩展独立明确授权，复用 A runDailyTask 归档及入箱，避免把 refresh grant 当成自动归档授权；用户本机启动验收。该轮未访问实际用户 DB 或部署；无公网入口，不自动启用任何授权。
