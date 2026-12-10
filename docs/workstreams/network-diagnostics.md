# 窗口 B — 网络诊断中心

2026-12-11 · B-01 · feat/network-local-diagnostics
基线 main: 8e7df50ce7c927dd27acfd0722ecf399d1648a60。

## 本轮
- 独立 network.diagnostics 静态报告与显式本机 CLI；使用 SDK v1、Node 标准库、Supervisor，未修改全局目录、公共接口、锁文件或其他业务。
- 本机网卡/DNS 配置、Linux/macOS 默认路由、固定目标 A/AAAA 和逐族首个 IP TLS、环境代理变量名称与显式 loopback HTTP CONNECT。
- 固定目标、无 shell、有限时限和输出、报告 HTML 转义、无代理密钥、仅本机私有导出。非 200 CONNECT 与 DNS 失败等分别报告。
- 测试文件加入既有 CI glob，覆盖模拟采集、loopback 代理、路由解析、报告与安装启停卸载。首个 head 4ef8476 的 CI 48590495521：core 通过，application 因 Next.js 扩展 ProcessEnv 导致三项类型错误，已修正最小子进程环境和代理变量输入类型；修复 head 待 CI；未在用户主机或浏览器执行，勿视为实际网络诊断结果。
- 仅独立远端分支；集成窗口维护全局 ROADMAP/HANDOFF/CHANGELOG/版本档案。当前使用独立实际插件 ID，与规划占位不冲突。未来映射、资源及联网任务运行契约由集成窗口协调。

## TodoList
- [ ] 核实本 PR 当前 head 的 core、application、OCI CI；修复失败并补插件浏览器验收。
- [ ] 改进默认路由按地址族单独呈现、DNS 多目标/多服务器对照、代理端到端 TLS / SOCKS 与出口证据。
- [ ] NextTrace/MTR 版本发现、固定参数执行、结构化测量和安全边界。
- [ ] Globalping 探针选择、任务状态、配额及失败证据。
- [ ] ASN/运营商/骨干网、目标/回程证据，明确不可观测项。
- [ ] 历史趋势、定时任务、异常通知；资源保留、卸载及权限协作。
预计 6–9 个后续开发轮次，随 CI 与公共能力进展调整。
