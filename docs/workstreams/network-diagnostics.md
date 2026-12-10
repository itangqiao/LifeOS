# 窗口 B — 网络诊断中心

2026-12-11 · B-05 · feat/network-local-diagnostics · PR #21
原基线 main 8e7df50；观察 main ce39be4。

## 本轮
- B-04 head af17a3c push CI 48592923559 已成功；PR CI 48592936424 核查时仍进行。
- 显式 --trace=nexttrace|mtr|both 与 --trace-family=4|6。固定 Cloudflare DNS IP、3 次、20 跳、两工具串行、35 秒子进程超时、256 KiB 输出上限；临时 HOME/XDG/cwd，无 sudo、无 shell、关闭 GeoIP/PTR。
- NextTrace MTR JSON v1 与 MTR report.hubs 独立解析；目标回应与进程完成分离，未知 RTT 留空，保留逐跳 IP/发送数/丢包/RTT/标准差。非零退出的部分输出暂不保留；不推断回程、运营商或业务端口可达性。
- 新增 4 项确定性测试；参考上游正式契约与 man page。当前提交 CI 待确认，真实工具、真实网络、专项 Chromium 仍待验收。旧工具缺失 JSON 支持或权限不足会明确失败；无自动安装或提权。
- 仅窗口 B 文件；共享接口、全局文档及锁文件未动。PR 保持 Draft。

## TodoList
- [ ] 核实 B-05 当前 head CI；专项浏览器、真实代理/出口与 NextTrace/MTR 实测。
- [ ] Globalping 探针选择、任务状态、配额及失败证据。
- [ ] ASN/运营商/骨干网、目标与回程证据；明确不可观测项。
- [ ] 受控目标选择与 TCP 探测、历史趋势、定时任务及异常通知。
- [ ] 动态交互、系统代理、资源保留与权限协作。
预计 4–6 个后续轮次，依 CI 和公共运行契约调整。
