# A-05d 本地情报收件箱

可信本机、Node 22+，显式确认，将指定日报可重建的候选写入本地收件箱：

```bash
node --experimental-strip-types plugins/ai-intelligence/inbox-cli.ts publish .lifeos/product-history .lifeos/intelligence-inbox 2026-12-11 --confirm-local-inbox
node --experimental-strip-types plugins/ai-intelligence/inbox-cli.ts list .lifeos/intelligence-inbox
```

可追加 --membership-history <dir>，与生成日报时使用的档案一致。使用单次任务根时显式指定其 product-history、membership-history。收件箱必须与档案独立；不可提交真实记录。收据按候选 ID 原子无覆盖写入，重复执行保留原入箱时间，冲突、损坏、锁竞争时拒绝。部分写入失败可显式重新执行，已入箱项保持；2000 条上限，旧记录须显式归档，无自动删除。可信本机合作锁、无 fsync/分布式保证；遗留锁须确认持有者停止后人工处理。

统一报告新增可选 --local-inbox <dir>（默认 .lifeos/intelligence-inbox），只读显示最近 30 条已入箱情报，与人工确认账本独立。此为真实本机写入渠道，并未实现邮件、推送、外部投递或定时调度；没有声称外部消息已送达。正式持续授权、自动重试和外部渠道由 D 的公共契约接入。候选仅表示索引差异，仍需核查官方原文。

显式授权的零候选写入建立并验证空收件箱目录，允许首次基线后的统一报告显示空状态；只读 list 或未授权操作不会创建目录。