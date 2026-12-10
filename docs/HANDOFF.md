# LifeOS — 当前开发交接

更新：2026-12-11，第三十六轮（I-09）。实际 Git/PR/CI 最新结果优先于本快照。

## 快速恢复
读 AGENTS、ROADMAP、PRODUCT、本文件与各分支 docs/workstreams/。A/B/C/D 独立分支/worktree；集成窗口统一维护全局文档、依赖和合并顺序。固定最新 head，核实确定性及专项 CI、实际审查和依赖后合并；外部联网单列。禁止强推或覆盖其他窗口。

## 主线
- main 检查点 5d02f2f40b8c450fa70e9f6d00ac7f287ae28595。#41 文档合并 cc919ce（48597912952 确定性三 job 成功，旧 live probe 失败），dev.35 进入主线。上一轮 main 48597625627 成功。
- #40 head 133685e，Foundation 48597667121 首次 OCI 因 Docker command timed out 失败，单独重跑 OCI job 149336873012 成功；core/application 成功，旧 live probe 失败独立记录。专属真实模型 probe 48597608234 成功生成 HTML，5 条索引、未截断。审查后转 Ready 固定 SHA 合并 5d02f2f。
- 最新 main 48598612264 运行中。七项排除保持，dev.36 为开发检查点。

## 窗口快照
| 窗口 | head / PR | 进度与阻塞 |
|---|---|---|
| A | 1b6b0c6 / Draft #42 | #40 独立模型索引已合并；统一模型情报与来源变化时间线，48598578798 运行中。 |
| B | a3b7c59 / Draft #21 | B-10 外部 monitor-cli、profile 锁、异常状态去重、专用浏览器 workflow；最新 CI 尚未查到。旧 efc9898 48596481806 四 job 通过；独立集成专项见下。 |
| C | f645376 / Draft #39 | 旧 b9afdb2 双 CI 48597905044/48597905063 成功（Foundation 确定性通过、旧 live probe 失败），36/36、真实静态及虚构原型 Chromium 成功。最新完整编辑与撤销重做双 CI 48598520881/48598521139 运行中。 |
| D | a7b802c / Draft #35 | 新 push 48598269497 与 PR 48598283419 失败；push 真实 OCI 成功，TS7022 两处及统一目录状态断言 changed/matched 失败；已协调。PR 家谱专项 48598283348 运行中。 |

## 并行专项及协调
- B 独立验收分支 integration/network-probe-efc9898，提交 7bff5e8，固定旧 efc9898。实际 CI 48598240419：network-browser 成功（模拟数据、真实 Chromium 桌面/移动宽度、CSP、无外部请求、安装启停卸载）；network-live 失败。Runner 发行版 mtr-tiny 实测返回 status=ok、hops=0、destination=unconfirmed；Globalping 固定公共目标、单 SG ping 返回 HTTP_400、零探针。只输出状态摘要，未访问用户网络或保存私人报告。已评论 #21 要求核实上游请求契约和空跳点语义；真实双主机、代理及 NextTrace 等仍待验收。B 最新已新增专用浏览器 workflow，避免重复建设。
- D #35 已评论新失败：scripts/plugin-oci-active-smoke.ts:23 staticStore / :100 removal TS7022；tests/plugin-unified-catalog.test.ts:14 实际 changed 与预期 matched。保留安全断言，核实真实语义后修复。混合边仅候选单向 static parent→managed 叶节点，未合并；升级停旧写入者、统一根目录、禁止盲删锁。
- C 原型仅固定虚构数据、loopback、内存编辑，非生产入口；正式动态授权、资源与持久化依赖 D。静态原始档案及快照明文，词典候选待复核。A 模型日期/分类是公告索引和产品提及，非实际权限或生效日期；旧来源故障独立记录。
- B 外部 CLI 调度需明确操作者授权，不以静态插件启用代表定时器授权；停用、卸载与任务停止待契约。无已知根依赖锁或数据库迁移变化，合并前复核最新路径。

## 下一轮 TodoList
- [ ] 核实 main 48598612264 与 dev.36 文档 CI。
- [ ] B #21 修复 Globalping HTTP_400 与空跳点语义，核实最新专属浏览器、实际工具/API 及静态交付门槛。
- [ ] D #35 修复类型和联合状态断言，真实混合 OCI 与全 CI。
- [ ] A #42 统一模型情报与时间线，真实来源及确定性 CI。
- [ ] C #39 最新双 CI，虚构原型收敛及独立验收；生产动态数据契约待 D。
- [ ] 协调实际插件 ID、数据资源归属、动态 UI、授权调度；逐个合并、主线复验及版本管理。保留认证、数据库、SDK/CLI、移动端、自托管、安全与持续测试。

## 长期决策
模块 DLC、父子依赖、物理卸载、业务数据默认保留和二次确认清除、共享资源保留。1Panel 风格、真实进度、Next.js/TS、node:test + Playwright。公开仓库禁止私人数据、密钥和运行日志。本轮采用远端审查、实际 CI 和隔离 Runner 探测，未访问用户本机。
