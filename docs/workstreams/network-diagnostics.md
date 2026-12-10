# 窗口 B — 网络诊断中心

2026-12-11 · B-02 · feat/network-local-diagnostics · PR #21
基线 main: 8e7df50ce7c927dd27acfd0722ecf399d1648a60。

## 本轮
- B-01 修复提交 00150fd 的 push CI 48590677470 与 PR CI 48590697192 均完成且成功，PR 可合并，仍保持 Draft。
- B-02 默认路由按族独立保存成功/失败，显式 DNS 服务器对照 A/AAAA，不替换配置 DNS；HTTP CONNECT 与同一隧道 TLS 验证分阶段计时。
- 固定目的域名、显式 opt-in DNS IP、无 shell、无代理凭据，TLS 校验证书。增加两个测试，模拟 DNS 对照和逐族路由、真实 loopback CONNECT 接受但 TLS 失败。
- B-02 初次 head 2ee16eb 的 CI 48591704542 / 48591722973 发现旧代理断言遗漏迁移导致 core/typecheck 失败；已修复断言，修复 head 待完整 CI；没有用户网络实测或插件专项 Chromium。代理成功 TLS 实测待补。出口 IP、SOCKS、多目标仍未实现。
- 仅网络插件、测试、独立交接文档；共享接口与全局文档未修改。实际插件 ID network.diagnostics，规划占位映射及动态联网契约后续协调。

## TodoList
- [ ] 核实 B-02 CI 并补专项浏览器验收。
- [ ] SOCKS5、真实代理 TLS 验证、IPv4/IPv6 出口证据、多目标重复检测。
- [ ] NextTrace/MTR 版本发现、固定参数执行、结构化测量和安全边界。
- [ ] Globalping 探针选择、任务状态、配额及失败证据。
- [ ] ASN/运营商/骨干网、目标/回程证据，明确不可观测项。
- [ ] 历史趋势、定时任务、异常通知；资源保留、卸载及权限协作。
预计 5–8 个后续开发轮次，随 CI 与公共能力进展调整。
