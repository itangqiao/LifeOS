# A-05c 单次日报任务适配

Node 22+，可信本机明确授权：

```bash
node --experimental-strip-types plugins/ai-intelligence/daily-task-cli.ts .lifeos/intelligence-task --confirm-local-collection
```

执行固定产品/会员采集器，依序报告 collect、archive、report 阶段开始和真实完成，stderr 为 JSON 行，stdout 为最终 JSON。独立任务根含 product-history、membership-history、reports；使用原档案规范与容量上限。完整、部分成功、全失败分别标为 complete/partial/unavailable，后者生成失败观测日报且退出码 2；异常退出码 1。跨北京时间午夜时日报使用较晚观测日并标记 crossDay，另一天可离线回看。各档案独立提交，第二写入失败保留第一记录，不伪造原子事务；遗留锁人工核实，禁止盲删。CLI 确认不构成持续授权，尚未接入 Kernel 调度、任务中心、实际通知或安装页面自动刷新。此接口为 A 内部候选，D 需提供正式授权/调度契约后再接入，不修改公共 SDK。历史参数可显式指向任务根下各档案。

## 本地入箱与离线补投

```bash
node --experimental-strip-types plugins/ai-intelligence/daily-task-cli.ts .lifeos/intelligence-task --confirm-local-collection --confirm-local-inbox
node --experimental-strip-types plugins/ai-intelligence/daily-task-cli.ts replay-inbox .lifeos/intelligence-task 2026-12-11 --confirm-local-inbox
```

入箱为独立显式授权；默认单次采集不写收件箱。日报与两个独立档案先完成，再将当次涉及的北京时间观测日中可重建的全部候选写入任务根 inbox（包含该日较早未入箱候选；跨午夜覆盖两日）。原三阶段进度仍仅表示采集/归档/报告，最终 JSON inbox 单列每日报告的入箱结果、截断与新写入/已有数量。complete 仅表示当次可重建候选入箱完成，不代表外部送达、已读或全部政策变化。失败时不推断写入数量；退出码 3，保留报告及已写收据。replay-inbox 使用同一任务锁，只读既有档案、仅写本地 inbox；选择有观测的日期并明确确认，不重新联网，不生成重复日报；重复入箱保留首个收据。档案移出可能导致候选变化、身份冲突需人工核查。收件箱锁及硬链接临时工件遗留时安全拒绝，先确认所有写入者退出并核查收据，禁止自动删除。未实现自动重试、长期授权或外部投递。统一页面可用 --local-inbox .lifeos/intelligence-task/inbox 与对应 --product-history/--membership-history 参数读取。

明确授权的空候选入箱也创建并检查任务根 inbox；因此首次基线完成后可显式加载空收件箱。未授权入箱的单次采集不会建立该目录。统一安装、日常更新与恢复命令见 [README](README.md)。