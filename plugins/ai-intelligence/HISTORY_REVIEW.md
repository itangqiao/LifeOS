# A-05b / A-06a 历史索引与本机确认账本

在可信本机，Node 22+：

```bash
node --experimental-strip-types plugins/ai-intelligence/history-review-cli.ts index .lifeos/product-history .lifeos/exports/history-index.html --membership-history .lifeos/membership-history
node --experimental-strip-types plugins/ai-intelligence/history-review-cli.ts list .lifeos/product-history .lifeos/intelligence-review 2026-12-11
node --experimental-strip-types plugins/ai-intelligence/history-review-cli.ts ack .lifeos/product-history .lifeos/intelligence-review 2026-12-11 <candidate-id> --confirm-review
```

会员目录可选，list 与 ack 必须使用相同档案参数。索引按北京时间列出有观测记录的日期、采集次数及请求状态；指定日详情仍用 daily-cli report，索引 HTML 无脚本和网络，拒绝覆盖。list 离线列出本日候选及待确认/已确认状态；ack 明确确认指定日报中的实际候选，创建按稳定 ID 命名的不可变 JSON 收据，重复确认保留原收据。只记录用户已查看/确认，不声称已发送通知；尚无消息投递、失败重试或自动任务。源归档、输出和确认账本必须独立路径；不自动删减，持久化账本留在私有目录；有界单收据，未实现全局容量管理或 fsync/崩溃恢复。移出旧档案可能改变候选集合与首次基线，账本只能核对仍可重建的候选，不伪造已确认状态。未访问个人账户或用户本机。

## 统一页面
现有生成/刷新 CLI 支持 `--product-history <dir>` 和 `--review-ledger <dir>`，默认分别为 `.lifeos/product-history`、`.lifeos/intelligence-review`，会员目录沿用原参数。默认产品档案不存在时保留旧行为；显式不存在或破损档案/收据拒绝生成，读取不创建目录。页面展示最近归档日候选与人工确认状态，最近 30 日请求统计，使用折叠区压缩页面；确认仍需本机 CLI，不执行 JS、不发送通知。档案日期独立于本次网络采集时间。刷新前先准备只读档案视图，继续使用原 CAS，未开启自动采集。