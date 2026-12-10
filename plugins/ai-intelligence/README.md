# AI 产品情报（独立插件）

首版覆盖官方 OpenAI Codex 与 Google Gemini CLI GitHub Releases：
- https://github.com/openai/codex/releases
- https://github.com/google-gemini/gemini-cli/releases

在仓库根目录运行（无需 API 密钥，公开 GitHub API 有匿名限额）：

```bash
pnpm ai:intelligence .lifeos/exports/ai-intelligence-$(date +%Y%m%d-%H%M%S).lifeos-plugin
```

在 /plugins 选择生成的文件，检查后安装、启用并打开独立页面。报告显示正式版、最近 10 条发布中过去 24 小时的更新、发布时间、来源及有界说明节选。部分请求失败会标示；全部失败不生成包。输出路径存在时拒绝覆盖。

刷新：安装并启用后，在仓库根目录执行 `pnpm ai:intelligence:refresh --confirm-local-refresh`。先获取旧快照计划，再采集；四个请求全部成功且安装状态与内容摘要未变化才原子替换页面。保留现有安装、启用和依赖；重新打开独立页面或刷新浏览器。失败时保留已安装快照。此方式仅更新内容，Manifest 变更仍需独立升级方案；暂无历史回滚。独立 HTML 不联网、不执行脚本，源地址可复制核查。采集命令由可信本机操作者显式运行，卸载不删除仓库开发源码或外部导出的包文件，可手动删除私有导出。无自动采集、历史归档、ChatGPT/Gemini 网页发布或 AI 摘要；后续在授权网络任务与插件资源管理完成后扩展。

## 后续开发范围（2026-12-10）
保留 ChatGPT 产品与会员权益/价格/额度、Codex、OpenAI 模型发布/能力、自动日报、历史差异及重要通知。Gemini 产品、Gemini CLI、Google AI Studio、OpenAI API、Google AI API 更新不再进入后续路线图。首版 Gemini CLI 采集、快照、刷新和测试保留原行为，作为兼容历史实现；本次不删除代码或旧报告。
