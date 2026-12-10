# 网络诊断中心（B-11）

独立可安装静态报告插件，ID `network.diagnostics`，复用 SDK v1 与现有文件 Supervisor。规划占位 network / network.local / network.trace / network.probe 不变；当前实际插件为独立根节点，无公共 API 变更、无第三方依赖。后续父子插件映射需与集成窗口协调，避免双重登记。

## 使用

Node >=22.16，仓库根目录执行：

```sh
node --experimental-strip-types plugins/network-diagnostics/src/cli.ts .lifeos/exports/network-$(date +%Y%m%d-%H%M%S).lifeos-plugin --confirm-network-probe --proxy-port=7890 --dns-server=1.1.1.1 --socks-port=7891 --egress
```

代理端口和对照 DNS 均可省略；仅在明确指定 IP 时向该 DNS 服务器发出固定域名查询（会暴露查询域名及来源地址）。显式确认后读取执行主机网卡与 DNS 服务器、Linux/macOS 默认路由，向配置 DNS 解析固定 www.cloudflare.com 的 A/AAAA，并对各族首个地址直接做验证证书的 TCP/TLS 443 握手。显式端口测试 127.0.0.1 HTTP CONNECT 固定目标，并在同一隧道验证目标 TLS 证书；两阶段分开记录，无认证或凭据。Node Resolver 不是系统 getaddrinfo；DNS 无记录、网络失败、未测试分别记录。测试耗时不是 RTT、网速或运营商质量。网关按 IPv4/IPv6 独立记录，命令失败不覆盖其他地址族证据；不推断网关在线。容器内部观测不代表宿主机/手机。

在 /plugins 导入包、安装、启用、打开独立页面。静态 HTML 无脚本、外链或自动探测。卸载清理安装副本；外部导出由操作者手动删除。重新运行生成新文件，不覆盖现有文件；原地刷新及历史持久化待后续方案。报告含本机 IP、DNS 与网卡名称，属于私有数据，建议只存放忽略目录 .lifeos/，文件创建权限 0600；不要上传报告、提交日志或共享公开截图。

## SOCKS5 与出口观测（可选）
- `--socks-port=<port>`：Linux/macOS 系统 curl（固定安全 PATH；未安装显示未确认），显式 127.0.0.1 无认证 SOCKS5h，由代理解析固定目标，默认 HTTPS HEAD 验证证书与 HTTP 响应。
- `--egress`：对有配置 DNS 地址的 IPv4/IPv6 直连、已指定 HTTP/SOCKS5 代理分别执行独立 HTTPS GET https://www.cloudflare.com/cdn-cgi/trace。保留服务端观测 IP、地址族和 Cloudflare colo（官方说明：https://developers.cloudflare.com/fundamentals/reference/cdn-cgi-endpoint/）。目标服务可看到请求来源；报告仅本地私有保存，原始响应不保留。
- curl 禁用配置文件及隐式代理、禁止重定向和不安全 TLS，固定目标、限定超时和输出。各路径独立请求；直连指定解析地址，透明代理仍可能影响出口。时间为累计 TCP/TLS/HTTP 时间；代理 TCP 可能仅到本机端口。服务节点不代表运营商、回程或地理出口位置。单次观测不代表长期质量。

## 多目标采样与路由工具准备（可选）

`--quality-samples=3` 对 Cloudflare、Google、GitHub 的 HTTPS HEAD 分别按 IPv4、IPv6 和已指定的 HTTP/SOCKS5 路径执行 2–5 次采样。最多 60 次独立请求，最多 4 个并发，按目标及采样批次串行执行；每次最多 8 秒 curl 内部时限，整体最坏可能接近 150 秒。各网站可观察来源 IP；不跟随重定向，4xx/5xx 和连接错误属于本次 HTTPS 失败；IPv6 不存在或访问限制也可能导致失败。成功率排除未确认，分别展示成功、失败、未确认次数及成功样本最小/中位/最大耗时；极差仅在至少两次成功时展示。样本明细保留在私有报告；不等于 ICMP 丢包、RTT 或长期 SLA。未提供选项时不执行额外请求。curl 参数依据 https://curl.se/docs/manpage.html 。

`--trace-tools` 仅检查可信本机已安装的 nexttrace、mtr 版本，固定系统与常见 Homebrew PATH、无 sudo、不安装或执行路由探测。版本输出只提取受限版本号。实际探测见下节；NextTrace 参考 https://github.com/nxtrace/NTrace-core 与 https://nxtrace.github.io/NTrace-core/docs/mtr-json.html ，MTR 参考 https://github.com/traviscross/mtr/blob/master/man/mtr.8.in 。不可据版本推断 JSON 或权限可用。

## ICMP 路由探测（可选）

`--trace=nexttrace|mtr|both` 显式启动有限 ICMP 路由探测；`--trace-family=4|6` 默认 4，默认 Cloudflare DNS 目标 1.1.1.1 或 2606:4700:4700::1111；可显式 --trace-target=<IP> 选择匹配地址族的公共 IP，操作者须有授权。仅运行可信本机已安装工具，不自动安装或 sudo；每跳 3 次、最多 20 跳、单工具 35 秒进程超时、256 KiB 输出上限；两个工具依序执行。临时工作目录与 HOME/XDG_CONFIG_HOME 独立，执行后清理；固定 PATH 与环境，不读取代理凭据。NextTrace 使用 MTR JSON v1 最终报告（-r --json）并关闭 GeoIP/PTR；MTR 使用 JSON 报告及 --no-dns。旧版本、不支持 JSON 或权限不足均记录失败/未确认；目前尚无真实二进制成功验收。

仅保留结构化 TTL、IP、发送数、丢包率与 RTT（无回应时 RTT 留空）。NextTrace 以 path_end 判定目标回应；MTR 仅在目标 IP 自身有回复时确认。进程退出 0 不代表目标可达；中间跳不回应可能是 ICMP 限速。禁止用单跳丢包直接判断链路故障或宣称回程路径。两工具支持的协议、输出和实际测量环境仍需验证；超时或非零退出的部分输出暂不保留。参考 https://nxtrace.github.io/NTrace-core/docs/mtr-json.html 和 https://github.com/traviscross/mtr/blob/master/man/mtr.8.in 。

## Globalping 全球探针（可选）

`--globalping=ping|traceroute|mtr` 明确授权调用 Globalping 官方 HTTPS API，一次只创建一个测量，固定 IPv4 公共目标 1.1.1.1。默认 HK、SG、JP 各一个探针；`--globalping-from=HK,SG+AS13335,JP` 或 `--globalping-from=HK,SG+Cloudflare,JP` 指定国家/地区代码及可选 ASN 或网络名（示例选择器，实际探针可用性未确认）。最多 3 个探针，Ping/MTR 请求 3 个包，Traceroute 使用服务默认值。服务选择的实际探针位置/网络/ASN 单独呈现。未指定 --globalping 时不调用外部 API。

无账户、令牌、自动重试或重定向；单次 POST 后每 2 秒轮询，最多 15 次 GET、单请求最多 8 秒、整体请求截止 60 秒、单响应 512 KiB。HTTP 429、无探针、超时、离线、失败和无效响应分别记录；已取得的最后一次结构化快照保留。仅保存测量 ID、选项、探针元数据及结构化统计，不保存 rawOutput、探针 DNS 或原始响应。Globalping 公开 API 的测量结果可能被第三方查询；只提交固定公共目标与明确指定的探针选择，不发送本机网络报告。服务可能观察 API 调用来源 IP。

测量结果是远程探针到目标的证据；不能当作本机的回程。参考 https://globalping.io/docs/api.globalping.io 与 https://github.com/jsdelivr/globalping-go/blob/master/measurement_models.go 。当前采用契约模拟测试，真实 API 兼容性、地区和运营商探针可用性待独立实测。

## ASN 与骨干网（可选）

`--asn-lookup` 必须同时启用本地 trace，明确同意向 RIPEstat network-info API 查询本次本地逐跳公共 IP 候选（其中可能包含自己的公网地址）。不查询网卡、DNS 或出口字段；保守排除 IPv4 私网/CGNAT/文档等、IPv6 非全局候选/文档/特殊地址。过滤仅是保守候选判断，并不证明全球可路由。每份报告最多 20 个去重 IP、3 并发、每请求 5 秒、128 KiB；429 后停止后续批次。不发送完整报告、无凭据、重定向或自动重试。未指定时不进行 RIPEstat 外部查询；Globalping 自带 ASN 可直接标注。

本地 RIPEstat 前缀与起源 ASN 校验覆盖关系并保留多起源；Globalping 提供的 ASN 与本地 BGP 起源证据分开。使用基于 PeeringDB 的小型静态标签表（AS4134/4809/23764、4837/9929/10099、9808/58453/58807）；未知 ASN 保留数字，不猜测商业线路等级或网络地理位置。起源 ASN 并非完整转发 AS 路径；CN2 GIA/GT、9929 商业产品和回程需独立验证。参考 https://stat.ripe.net/docs/data-api/api-endpoints/network-info.html 与 https://www.peeringdb.com/asn/4809 等公开 ASN 条目。

自定义目标仅本地 NextTrace/MTR，固定公共 IP 字面值、拒绝域名/私网/特殊地址、不接受任意命令；Globalping 仍固定公共目标，避免误公开私人目标。真实 RIPEstat/API 与工具实测待完成。

## 双向主动探测与目标侧证据（可选）

在获准测试的目标服务器安装可信 MTR 或 NextTrace，执行 `node --experimental-strip-types plugins/network-diagnostics/src/route-evidence-cli.ts .lifeos/exports/reverse.route-evidence.json --confirm-network-probe mtr <服务器公网IP> <本机公网IP>`。仅运行一次受限 trace，记录声明源/目标、地址族、是否在本机接口发现声明源、实际结束时间及逐跳统计；不强制绑定来源接口。文件 0600、拒绝覆盖，不含网卡清单、凭据或原始工具输出。通过可信渠道手动转移文件。

本机执行 CLI，显式指定 `--trace=mtr --trace-target=<服务器公网IP> --trace-source=<本机公网IP> --reverse-evidence=<文件路径>`；IPv6 添加 --trace-family=6。可选 --egress 提供本机独立 HTTPS 出口候选。导入前限制 128 KiB、普通文件、版本/时间/端点/指标校验，仅保留结构化字段。无 SSH 自动连接、远端执行、网络上传或任意命令。源地址须为匹配地址族的公共候选 IP。

报告分别展示两次测量及目标 RTT；声明端点互换、同工具、实际结束时间相差 ≤15 分钟且两个工具结果成功时标为 matched。工具成功与目标回应分开；不同端点、时间、工具或测量失败均明确降级。导入文件未签名，匹配不证明主机身份或真实源地址；接口/独立 HTTPS 出口仅为来源候选。两次主动探测不等于同一数据包的回程，NAT/防火墙/动态路由可能影响；不推断单向延迟、商业等级或完整 AS 路径。真实双主机实测待完成。

## 私有历史与趋势（可选）

`--history-profile=home-telecom` 显式保存精简快照至仓库根目录 .lifeos/network-history/<profile>/。档案名仅 ASCII 字母数字、下划线及连字符（最多 32），操作者应按主机、网络环境及代理节点分别建档。同一代理端口切换节点仍须换档案。目录要求当前用户私有权限、拒绝最终目录符号链接；记录 0600，以同目录临时文件及排他链接追加，不覆盖，最多读取最近 90 个匹配文件，每个 32 KiB；无效记录计数并跳过。不自动删除既有档案；操作者自行删除或归档，卸载插件不会清理外部文件。

建议与 `--quality-samples=3 --egress --trace=mtr` 配合。仅保留目标、路径、端口、样本数、统计、观测出口 IP、路由指纹和时间；无完整网卡/DNS/原始报告、无第三方上传。序列按档案、目标、路径、端口、采样次数隔离；不同配置不合并。当前报告最多展示 90 份匹配时间点的表格。至少 3 个有效历史（最近 5 份匹配）以中位数为参考：当前耗时至少翻倍且增加 ≥50 ms，或成功率降低 ≥25 个百分点（成功率比较要求无未确认样本）。出口变化及两次目标回应的路由指纹变化作为观察事件，不直接认定故障。路由指纹包含 TTL/IP，ICMP 限速、负载均衡也可导致变化。

默认不开启历史，现有 CLI 可作为外部调度入口，当前无内部定时器或通知发送；可使用下节监测入口。输出包先写入，历史追加失败时 CLI 报错、已生成包仍保留；真实长期采样待验证。

## 可重复监测与事件输出

复制 monitor.example.json 到私有目录，修改档案名、samples、egress、可选 httpPort/socksPort 与 trace（tool/family/target）。在仓库根目录执行 `node --experimental-strip-types plugins/network-diagnostics/src/monitor-cli.ts .lifeos/monitor.json --confirm-network-probe`。每次仅执行一轮，产生唯一文件名的私有报告及历史快照；Linux cron/systemd timer 或 macOS launchd 可调用此命令，需操作者配置工作目录、PATH 和间隔（建议至少 15 分钟）。不自动开启后台任务、外部通知或全局调度。普通 CLI 的 --monitor 需要 --history-profile 和 --quality-samples。

所有历史启用运行对同档案使用排他 .run-lock，正常结束/报错释放；崩溃遗留锁须确认记录 PID 已退出且无在途运行后手动解除。不同档案可并行。监测状态随同一历史快照追加；保留初始异常基准，重复异常不重复发出 opened；缺失/未确认样本不触发恢复，延迟恢复要求 ≤初始基准 1.5 倍且增加 <50ms，成功率恢复要求距基准 ≤10 个百分点。配置改变标记 reset，旧活动异常不自动结案。最近 90 份档案读取窗口之外的状态不可保证恢复；单一档案应保持网络与配置稳定。

监测 stdout 为结构化 JSON，包含档案、活动异常数及 opened/recovered 状态变化；无 Webhook、邮件或通知发送。消费者须自行做持久交付和幂等，进程在写入历史后、输出前崩溃可能丢失 stdout，状态保存在历史中；不承诺恰好一次通知。外部调度不受插件中心停用自动控制，启停由操作者管理。后续由集成/Kernel 窗口确认许可、任务登记、停止与卸载协调。

## 工作台与事件补读

静态报告顶部概览四项状态，按本机连接与代理、网络质量与出口、路由与运营商证据、历史与监测分为四个原生折叠区域，默认仅展开基础诊断。历史序列展示最近 14 次中位 HTTPS 耗时的条形趋势及完整时间点表格；未知值留空。无需 JavaScript、表单或网络资源，保持当前静态插件隔离。

监测 stdout 的每个 opened/recovered 事件带稳定 SHA-256 id、档案、时间、配置摘要，便于消费者幂等处理。运行 `node --experimental-strip-types plugins/network-diagnostics/src/journal-cli.ts home-telecom [--since=2026-12-10T00:00:00.000Z]` 读取最近 90 份可读历史中的事件，按时间排序并去重；无探测、无外部传输，读取器可创建空档案目录。输出包含 skipped，无可靠投递或无限回溯承诺。消费者按 id 去重，并在读取窗口内补读；操作者保留私有日志。

## 验证

```sh
node --experimental-strip-types --test tests/plugin-network-diagnostics.test.ts tests/plugin-network-curl.test.ts tests/plugin-network-series.test.ts tests/plugin-network-route.test.ts tests/plugin-network-globalping.test.ts tests/plugin-network-asn.test.ts tests/plugin-network-reverse.test.ts tests/plugin-network-history.test.ts tests/plugin-network-monitor.test.ts tests/plugin-network-journal.test.ts
node --experimental-strip-types scripts/plugin-validate.ts plugins/network-diagnostics/manifest.json
```

测试包含模拟 DNS/TLS、IPv6 失败语义、本机 CONNECT 200/407、隧道 TLS 失败、显式 DNS 对照与逐族网关、转义及真实 Supervisor 生命周期；实时外网探测需在用户实际网络执行。CI 由既有 tests/*.test.ts、typecheck/build 与浏览器回归覆盖基础设施；本插件专属 .github/workflows/network-diagnostics.yml 使用离线固定数据进行导入、启用、隔离预览、趋势/监测显示、移动宽度、停用及卸载测试；不执行真实外网测量。

## 后续

系统代理、长期趋势；NextTrace/MTR 真实工具验收、更多授权目标与 TCP 模式；Globalping 真实 API 验收、更多受控目标与复用探针；扩展 ASN 标签、双主机真实验收；定时与通知。遵守 docs/PRODUCT.md 七项排除范围。
