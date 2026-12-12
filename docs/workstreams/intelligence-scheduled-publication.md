# 窗口 A — 完整日报调度衔接

2026-12-11。#77 已合并；main 9e14eac0d4baa1396c47c16f9366f5dbbbf504e1。#78 固定 refresh Web任务、#83 固定 pg-boss 12.41.0 候选及持久授权/每日claim 已合并。#83 实际 PG17 专项48634454525、408/408；当前 scope ai.intelligence.refresh 仅页面 CAS，不能扩大旧批准为归档和入箱。当前 A 独立 feat/intelligence-gated-daily-publication 基于实际 main。

本轮 P1 复用现有 daily-task：拆出 collectDailyObservations（仅内存采集）与 publishDailyObservations（宿主 gate 持有期间执行同一归档/报告/可选入箱函数）。旧 CLI 路径、合作锁、三阶段进度和退出码保持；gate 拒绝前无目录写入，单次 callback 重入拒绝，收件箱范围独立。四项新增确定性测试使用真实临时档案、既有 CLI 业务和与 TaskPublicationGate 同型的 fixture gate；不把 fixture 当正式授权验收。没有第二套队列、SDK、根依赖、公共权限、全局CI或其他窗口代码改动。最终 CI 待验。未访问用户本机或启动调度。

P0：本 PR CI 与集成；正式启用前用户本机验收、固定依赖/独立数据库与授权 worker 由 D/集成负责。P1：D 使用新明确完整日报 scope 与真实 durable claim、安装revision/cancel gate；固定私有任务根，复用本轮 observations，不重复采集；持有同一提交边界完成日报/入箱与静态CAS，明确不具备跨存储事务，未知结果拒绝盲重试。对账 task receipt/业务结果和页面，外部通知另授权。旧 refresh grant 不自动升级。P2 暂停。A 剩余必要工作为该切片 CI 及与 D 实际完整任务联调，约1–2个开发轮次（依赖共享契约与集成；估算）。不要提前启用或再自研调度。

## I-28 Kernel integration candidate
#87 merged d011220. #89 initial full daily handler b149f6d: frozen pg-boss PG17 fixture 48717452005 / job149755371300 passed (npm audit 0 vulnerabilities, actual full report/archive/inbox/page CAS); all five PR workflows succeeded. This revision removes the duplicate worker/dependency/deployment files, retaining the D-owned #86/#88 implementation, and directly reuses collectDailyObservations/publishDailyObservations. Explicit new scope daily-local-inbox; old refresh grants cannot silently widen. One claim, one collection, one receipt, commit gate held across persistence and installed-page CAS; existing A lock, catalog lock during archive writes. Unknown/partial writes retained and no automatic replay. #86 socket lifecycle still failed; no user worker deployed. Current revision requires fresh CI.
