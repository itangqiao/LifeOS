# AI 产品情报（独立插件）

首版覆盖官方 OpenAI Codex 与 Google Gemini CLI GitHub Releases：
- https://github.com/openai/codex/releases
- https://github.com/google-gemini/gemini-cli/releases

在仓库根目录运行（无需 API 密钥，公开 GitHub API 有匿名限额）：

```bash
pnpm ai:intelligence .lifeos/exports/ai-intelligence-$(date +%Y%m%d-%H%M%S).lifeos-plugin
```

在 /plugins 选择生成的文件，检查后安装、启用并打开独立页面。报告显示正式版、最近 10 条发布中过去 24 小时的更新、发布时间、来源及有界说明节选。部分请求失败会标示；全部失败不生成包。输出路径存在时拒绝覆盖。

刷新：先生成新包并检查，旧快照仍可用；目前需通过原管理入口卸载旧包、安装新包并启用（无业务资源、无自动覆盖）。独立 HTML 不联网、不执行脚本，源地址可复制核查。采集命令由可信本机操作者显式运行，卸载不删除仓库开发源码或外部导出的包文件，可手动删除私有导出。无自动采集、历史归档、ChatGPT/Gemini 网页发布或 AI 摘要；后续在授权网络任务与插件资源管理完成后扩展。
