# A-02 · 会员历史与看板

在可信本机、仓库根目录运行 Node 22+：

```bash
node --experimental-strip-types plugins/ai-intelligence/membership-history-cli.ts collect .lifeos/membership-history .lifeos/exports/membership-$(date +%Y%m%d-%H%M%S).html
```

将 collect 改为 report 可用已有归档重新生成静态 HTML，不联网。输出使用新文件名，HTML 放在专用归档目录之外，浏览器直接打开。每次尝试独立保存，包括全失败；每源比较最近一次更早成功记录，失败时展示历史有效证据并标记非当前确认。仅标识文档证据索引差异，未收录不等于权益取消。快照上限 200 次，每份 1 MiB；满时需人工移动旧快照到另一私有目录，禁止提交归档及报告。无自动删除、自动通知、账户采集或数据库迁移。报告不执行脚本、不访问网络。独立 HTML 可直接打开；统一情报页面接入见下方。A 专属联网探测工作流仅输出状态摘要，不上传证据文件；外部失败与确定性 CI 分开判断。

## 统一情报页面
默认读取 `.lifeos/membership-history` 中已存在的有效档案（仅缺少默认目录时保留旧版无会员区块行为），也可显式传入 `--membership-history <archive-dir>`。生成：`pnpm ai:intelligence .lifeos/exports/combined.lifeos-plugin --membership-history .lifeos/membership-history`；已启用插件刷新：`pnpm ai:intelligence:refresh --confirm-local-refresh --membership-history .lifeos/membership-history`。显式档案缺失、空目录或损坏时拒绝生成/更新；读取不创建目录，不发起会员网络请求。会员采集时间与产品采集时间分别显示。独立采集仍通过 history CLI；原有产品刷新全成功门槛不变，GitHub 403 时保留旧页，独立会员看板仍可使用。现有兼容源和外部数据不删除；自定义档案路径须每次显式指定。
