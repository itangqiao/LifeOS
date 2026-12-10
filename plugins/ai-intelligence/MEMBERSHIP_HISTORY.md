# A-02 · 会员历史与看板

在可信本机、仓库根目录运行 Node 22+：

```bash
node --experimental-strip-types plugins/ai-intelligence/membership-history-cli.ts collect .lifeos/membership-history .lifeos/exports/membership-$(date +%Y%m%d-%H%M%S).html
```

将 collect 改为 report 可用已有归档重新生成静态 HTML，不联网。输出使用新文件名，HTML 放在专用归档目录之外，浏览器直接打开。每次尝试独立保存，包括全失败；每源比较最近一次更早成功记录，失败时展示历史有效证据并标记非当前确认。仅标识文档证据索引差异，未收录不等于权益取消。快照上限 200 次，每份 1 MiB；满时需人工移动旧快照到另一私有目录，禁止提交归档及报告。无自动删除、自动通知、账户采集或数据库迁移。报告不执行脚本、不访问网络。当前为独立 CLI/HTML 切片，统一插件页面接入待后续。A 专属联网探测工作流仅输出状态摘要，不上传证据文件；外部失败与确定性 CI 分开判断。
