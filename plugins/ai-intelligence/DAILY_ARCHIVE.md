# A-04c / A-05a 私有情报档案与日报

Node 22+，可信本机，仓库根目录：

```bash
node --experimental-strip-types plugins/ai-intelligence/daily-cli.ts collect .lifeos/product-history .lifeos/exports/daily-$(date +%Y%m%d-%H%M%S).html --membership-history .lifeos/membership-history
node --experimental-strip-types plugins/ai-intelligence/daily-cli.ts report .lifeos/product-history .lifeos/exports/daily-20261211.html 2026-12-11 --membership-history .lifeos/membership-history
```

会员档案参数可省略。collect 实际采集六个官方/兼容请求并追加本次状态与成功证据（包括全失败的尝试）；report 完全离线，按北京时间观测日回看，事件仍带原公告/发布时间或会员观测时间。输出新 HTML 拒绝覆盖；失败生成不影响已追加的档案。独立于已安装静态插件，不更改安装收据或刷新门槛。会员原始档案留在既有独立目录，不重复复制。

专用产品目录限制 366 次、单份 512 KiB、总计 64 MiB；满时由操作者显式移出旧档，绝不自动清除。写入/读取共用本机目录锁，原子 rename，不保证断电 fsync；异常遗留锁须确认写入者已退出后人工处理，禁止盲删。观测时间严格递增，同一末次完全相同记录幂等。旧快照不自动导入。失败源档案保存状态，不保存上游错误正文；展示归档失败状态。所有产品请求失败仍可记录尝试，不冒充成功。

日报在保留档案范围内重算候选 ID（SHA-256），按实际证据内容或会员前后指纹转换去重。初次成功建立已见基线、失败不产生候选，回滚窗口消失不视为撤回；曾见完全相同证据再次出现不重复通知。单次变化索引和日报候选有界，截断明确标注；会员同时间戳观测不作可靠比较。此为**通知候选生成**，没有实际发送、发送确认账本、自动重试或后台调度；移出历史会缩小去重范围。模型/政策证据索引不是账户权威或政策生效证明。禁止提交私有归档和报告。后续接入 D 的授权任务契约及正式通知队列。
专项工作流 intelligence-daily-probe：使用隔离临时目录实际采集、离线重建并逐字节比较 HTML，首次观测候选应为零；至少一个保留方向的来源成功才判定探测通过，其它来源仍按状态单列，不代表全源成功。会员同时间戳的多份记录不作为后续基线。