# A-05c 单次日报任务适配

Node 22+，可信本机明确授权：

```bash
node --experimental-strip-types plugins/ai-intelligence/daily-task-cli.ts .lifeos/intelligence-task --confirm-local-collection
```

执行固定产品/会员采集器，依序报告 collect、archive、report 阶段开始和真实完成，stderr 为 JSON 行，stdout 为最终 JSON。独立任务根含 product-history、membership-history、reports；使用原档案规范与容量上限。完整、部分成功、全失败分别标为 complete/partial/unavailable，后者生成失败观测日报且退出码 2；异常退出码 1。跨北京时间午夜时日报使用较晚观测日并标记 crossDay，另一天可离线回看。各档案独立提交，第二写入失败保留第一记录，不伪造原子事务；遗留锁人工核实，禁止盲删。CLI 确认不构成持续授权，尚未接入 Kernel 调度、任务中心、实际通知或安装页面自动刷新。此接口为 A 内部候选，D 需提供正式授权/调度契约后再接入，不修改公共 SDK。历史参数可显式指向任务根下各档案。
