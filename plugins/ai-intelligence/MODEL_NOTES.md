# A-03 · OpenAI 模型情报

固定官方 Model Release Notes：https://help.openai.com/en/articles/9624314-model-release-notes 。索引最近 90 个北京时间日历日内的相关模型发布、退役和能力/可用性更新，最多 60 条，保留官方公告日期、标题、分类及产品提及标签。过滤 API 专项标题、Model Spec 与开源权重公告；关键词筛选有遗漏与误分类可能，标签仅表示文档提及，需核查原文，不能推断账户权限、 rollout 完成或退役生效日。保持用户已确认 API 与 Google 情报排除项。无 API 专项采集、账户数据或模型调用。

```bash
node --experimental-strip-types plugins/ai-intelligence/model-notes-cli.ts .lifeos/exports/models-$(date +%Y%m%d-%H%M%S).html
```

生成独立无脚本 HTML，失败不输出新报告，拒绝覆盖已有文件。可直接打开报告。专项 live probe 只保留状态摘要；实际输出、快照和个人数据留在私有目录。当前未接入统一报告及完整历史时间线，下一轮协调 #37 合并后复用来源级故障隔离。官方页面结构变化会拒绝识别或产生有限索引，专项 probe 与确定性 CI 分开核实。
