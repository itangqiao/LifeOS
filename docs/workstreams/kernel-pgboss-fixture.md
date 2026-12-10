# pg-boss 最小调度适配验收（I-27，2026-12-11）

基线 main 1e10cbd，#82 已合并，最新候选 d302343 的 Foundation 48632633293 四 job 成功。#78 已完成可信本机固定刷新、持久收据、CAS 和合作式取消，继续作为唯一业务执行权威。#81 独立，#60 暂停；本轮不改 D 业务源码、共享依赖锁、数据库迁移或运行权限。

## 候选及边界
- 公开上游 [npm 版本](https://www.npmjs.com/package/pg-boss?activeTab=versions) 核查候选 12.41.0，MIT，[Node 22.12+/PostgreSQL 13+](https://github.com/timgit/pg-boss)。当前项目 Node22.16+/PG17 满足公开最低版本；真实兼容性待 CI。
- 独立 CI 临时 PG17 服务、固定虚构凭据、临时插件目录与测试数据、固定 npm 直接版本，安装脚本关闭。传递依赖没有冻结；正式引入前须提交可复现 lockfile、审查安全与许可。未部署生产服务或新增根依赖。
- scripts/kernel-pgboss-fixture.mjs 仅明确 CI 参数执行，验证实际队列、停止/重建客户端后的持久任务、两个客户端竞争领取、现有 runIntelligenceTask fixture 的真实发布/收据、旧计划重复投递拒绝、失败零重试、待执行任务取消。独立 cron 队列仅执行无副作用标记，观察实际 Asia/Shanghai 定时派发与移除。CI 待实际结果，不承诺进程崩溃恢复或生产权限。
- [Queue jobs](https://pgboss.io/api/jobs)、[Scheduling](https://pgboss.io/api/scheduling)：队列状态仅代表输送状态；任务成功由 Kernel 收据确认。队列 cancel 不能替代业务提交前取消，超时/重复投递不可盲重试外部副作用。定时调度需要持续运行的实例。

## 下一步门禁
P0：本 PR 的专用真实 PG17 job、Foundation CI、实际日志与复审；#82 合并后主线回归；用户实际本机使用。P1：若试验通过，先固定受信数据库连接、独立队列角色、持久执行授权/撤销、安装实例绑定和单一幂等键，再采用薄适配复用 #78；队列重启/未知提交时禁止盲重放，需要隔离的 SIGKILL/租约及授权回归。自动日报发布仍须区分 refresh 与完整 daily-task 归档/入箱。P2：暂停 Dashboard、通用任务平台、SDK 重写及无需求扩展。

未接入任何真实自动任务、未访问用户本机或生产 DB。继续仅需当前验收及实际持续调度需求；不得按候选代码宣称已交付调度。
