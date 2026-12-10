# LifeOS — 当前开发交接

更新：2026-12-11，第三十七轮（I-10）。以实际 Git/PR/CI 最新结果为准。

## 快速恢复
读 AGENTS、ROADMAP、PRODUCT、本文件及各分支 docs/workstreams/。A/B/C/D 独立分支/worktree；集成窗口维护全局文档和合并顺序。固定最新 SHA，核实确定性和专项 CI、审查与依赖后合并。外部联网单列；禁止强推、覆盖其他窗口。

## 主线与操作阻塞
- main 5d02f2f40b8c450fa70e9f6d00ac7f287ae28595，48598612264 成功。#43 head 5abecc0 CI 48598867587 确定性三 job 成功，旧 live probe 失败独立记录；固定 head 合并操作两次以上返回内部错误，复核仍 open、main 未变。#42 转 Ready 操作重复返回 UNKNOWN Action failed，复核仍 Draft/open。未绕开门禁或直接推 main。
- 本轮无实际业务合并；本档案基于待合并的 #43 文档分支，需按依赖先合并 #43，再将后继文档 PR 改向 main 复验。七项排除保持。

## 窗口快照
| 窗口 | head / PR | 进度与阻塞 |
|---|---|---|
| A | 1b6b0c6 / #42 | 48598578798 确定性三 job 成功、旧 live probe 失败；模型专项 48598472764 成功，审查无未决线程、业务12个实际增量，先决#40已合并。转 Ready 工具失败。 |
| A | afaf1f7 / Draft #44 | 基于 #42，私有尝试档案、日报及候选去重；专属 48600428486 collect 报 invalid remembered release，未完成 replay；已评论要求规范化往返回归。 |
| B | a3b7c59 / Draft #21 | 专用 48598697858 通过；Foundation 48598697317 确定性三 job 成功，旧 live probe 失败；外部 monitor、异常状态与浏览器。真实接口待修复。 |
| C | b10f7af / Draft #39 | Foundation 48599642518 确定性三 job 成功、旧 probe 失败；专属 48599641488 成功，42/42、80人/160边、真实 Chromium 与缓存压力；虚构原型，生产权限/数据契约待 D。 |
| D | a7b802c / Draft #35 | 48598283419 失败，先前 push 48598269497 OCI 成功、TS7022/目录状态断言失败；家谱专用 48598283348 成功。 |

## 具体协调
- B：上轮 Runner 真实 MTR 返回零跳点、目标未确认；Globalping HTTP 400。核实官方 OpenAPI https://github.com/jsdelivr/globalping/blob/master/public/v1/components/schemas.yaml：IpVersion 仅 hostname 允许，固定 IP 字面值请求携带 ipVersion；全局 limit 与 location.limit 互斥，当前同时发送。已评论 #21（7593990950），要求移除 IP 目标 ipVersion、仅保留每地区 limit:1，内部独立限制探针数并实际复验；空跳点单列。未访问用户网络。
- A：#44 实际采集错误已评论（7593956477），建议检查 parseRelease 幂等及截断/trim 等可能原因，保留来源字段/URL校验。此为修复方向，尚未确认具体根因；#42 依赖 #40 满足，待 GitHub 恢复写操作。
- C 仅固定虚构数据开发原型，正式动态权限/持久化依赖 D；地域称谓候选待核实。D 不放宽安全校验，混合边未入主线。B 外部定时器需独立授权，不以静态启用代替；私有报告只本地。
- 当前无发现根依赖锁或数据库迁移变更；合并前复核最新路径、CI 与审查。

## 下一轮 TodoList
- [ ] 恢复 GitHub 转 Ready/合并操作，复核 #42/#43 实际状态并固定 head 逐个合并。
- [ ] #44 修复真实日报往返校验，重跑实际 collect/replay、依赖同步。
- [ ] #21 修复 Globalping 双重契约与 MTR 空观测，真实 API/工具及专项复验、静态交付。
- [ ] #35 修复类型与目录状态、完整 CI 和安全审查。
- [ ] #39 原型收敛，协调生产动态权限、持久化与资源归属。
- [ ] 维护文档及版本档案；保留 SDK/CLI、认证、数据库、移动端、自托管、安全与持续测试。

## 长期决策
模块 DLC、父子依赖、物理卸载、业务数据默认保留及二次确认清除、共享资源保留。1Panel 风格、真实进度、Next.js/TS、node:test + Playwright。公开仓库禁止私人数据、密钥及运行日志。本轮远端 GitHub 与官方契约核查，未访问用户本机。
