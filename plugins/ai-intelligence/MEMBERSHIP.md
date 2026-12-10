# A-02 · ChatGPT 会员政策证据采集

首个独立切片：Plus、Pro、Go 与 ChatGPT/Codex 用量限制的四个固定官方 Help Center 页面。采集公开正文中的价格、权益、用量相关短证据，并按来源保留采集时间、状态及证据摘要。API 专项更新排除；不读取账户、Cookie、凭据、地区结算页或实际剩余用量。

在仓库根目录（Node 22+）执行：

```bash
node --experimental-strip-types plugins/ai-intelligence/membership-cli.ts .lifeos/exports/membership-$(date +%Y%m%d-%H%M%S).json
```

可追加 `--previous <旧快照.json>` 比较。输出拒绝覆盖，全部失败不生成快照，部分失败明确保留错误状态。比较只表示采集到的证据变化；失败不推断删除，恢复成功但无上次成功基线时标为 no-baseline。当前指纹基于最多 40 条、每条最多 600 字符的归一化证据，可能遗漏内容；文档结构变化可能使来源失败。不将文档更新推断为所有账户的生效日期、地区价格或精确额度。

集成验收：使用上述命令在隔离私有目录真实联网，检查四源状态；测试使用固定虚构样本，不代表真实官方价格。下一切片将选择最近成功基线、区分文档变化与已确认政策变化，并接入统一情报报告。无需修改全局 CI 或 package.json。
