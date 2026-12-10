# 窗口 B — 网络诊断中心

2026-12-11 · B-07 · feat/network-local-diagnostics · PR #21
原基线 main 8e7df50；观察 main 877aeb5。

## 本轮
- B-06 head 1917874 push CI 48594379410 与 PR CI 48594395330 完整通过。
- 显式 --asn-lookup 查询 RIPEstat network-info：仅本地 trace 公共候选跳 IP、去重最多 20 个、3 并发、5 秒请求、128 KiB、429 停止；校验覆盖前缀与多起源 ASN。Globalping 自带 ASN 保留，未授权时不额外联网。
- PeeringDB 静态九项运营商标签；本地起源 ASN 与远端提供 ASN 分开。始终保留商业线路等级及回程未确认，禁止推断完整转发 AS 路径。
- --trace-target 本地公共 IP 字面值，匹配 IPv4/IPv6、保守排除私网/保留地址、拒绝命令/域名；默认目标不变。Globalping 固定目标不变，避免公开用户目标。
- 新增 5 项确定性测试，当前 head CI 待确认；真实 API、工具、用户网络与专项 Chromium 未验收。仅窗口 B 文件，公共契约与全局文档不动，PR 保持 Draft。

## TodoList
- [ ] B-07 CI 及真实工具/API、专项浏览器验收。
- [ ] 目标侧独立回程观测与证据导入。
- [ ] 私有历史、趋势、异常状态及定时接口。
- [ ] 动态交互、系统代理、权限和资源保留协调。
预计 3–5 个后续轮次，依实际验收和公共运行契约调整。
