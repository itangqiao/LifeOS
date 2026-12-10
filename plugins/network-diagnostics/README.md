# 网络诊断中心（B-02）

独立可安装静态报告插件，ID `network.diagnostics`，复用 SDK v1 与现有文件 Supervisor。规划占位 network / network.local / network.trace / network.probe 不变；当前实际插件为独立根节点，无公共 API 变更、无第三方依赖。后续父子插件映射需与集成窗口协调，避免双重登记。

## 使用

Node >=22.16，仓库根目录执行：

```sh
node --experimental-strip-types plugins/network-diagnostics/src/cli.ts .lifeos/exports/network-$(date +%Y%m%d-%H%M%S).lifeos-plugin --confirm-network-probe --proxy-port=7890 --dns-server=1.1.1.1
```

代理端口和对照 DNS 均可省略；仅在明确指定 IP 时向该 DNS 服务器发出固定域名查询（会暴露查询域名及来源地址）。显式确认后读取执行主机网卡与 DNS 服务器、Linux/macOS 默认路由，向配置 DNS 解析固定 www.cloudflare.com 的 A/AAAA，并对各族首个地址直接做验证证书的 TCP/TLS 443 握手。显式端口测试 127.0.0.1 HTTP CONNECT 固定目标，并在同一隧道验证目标 TLS 证书；两阶段分开记录，无认证或凭据。Node Resolver 不是系统 getaddrinfo；DNS 无记录、网络失败、未测试分别记录。测试耗时不是 RTT、网速或运营商质量。网关按 IPv4/IPv6 独立记录，命令失败不覆盖其他地址族证据；不推断网关在线。容器内部观测不代表宿主机/手机。

在 /plugins 导入包、安装、启用、打开独立页面。静态 HTML 无脚本、外链或自动探测。卸载清理安装副本；外部导出由操作者手动删除。重新运行生成新文件，不覆盖现有文件；原地刷新及历史持久化待后续方案。报告含本机 IP、DNS 与网卡名称，属于私有数据，建议只存放忽略目录 .lifeos/，文件创建权限 0600；不要上传报告、提交日志或共享公开截图。

## 验证

```sh
node --experimental-strip-types --test tests/plugin-network-diagnostics.test.ts
node --experimental-strip-types scripts/plugin-validate.ts plugins/network-diagnostics/manifest.json
```

测试包含模拟 DNS/TLS、IPv6 失败语义、本机 CONNECT 200/407、隧道 TLS 失败、显式 DNS 对照与逐族网关、转义及真实 Supervisor 生命周期；实时外网探测需在用户实际网络执行。CI 由既有 tests/*.test.ts、typecheck/build 与浏览器回归覆盖基础设施；本插件浏览器页面专项验收待补。

## 后续

SOCKS / 系统代理、出口证据、多目标与重复测量；NextTrace、MTR（固定参数/二进制版本与受控网络执行）；Globalping（远程探针与配额/超时）；ASN、运营商和回程证据分离；私有历史、定时与通知。遵守 docs/PRODUCT.md 七项排除范围。
