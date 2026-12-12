# 测试与验收

## 个人项目验收规范（2026-12-13）

- L1：文档仅审查差异；样式/文本运行必要类型与桌面交互检查。L2：独立业务展示/逻辑运行相关单测、typecheck/build 与相关桌面交互；未知依赖关系升 L3。L3：共享内核、认证授权、数据库、持久化、插件生命周期、安全、依赖/CI、自身测试门禁变更、正式发布及无法确定范围的情况，完整运行 pnpm test、pnpm typecheck、pnpm build 和适用的真实隔离/跨插件/数据库门禁。
- 自动分级采用严格文件白名单：纯文档 L1 省应用构建及 OCI；已知样式 L1、已审查的网络展示组件 L2 保留 core、application 及现有适用 Business 等专项，只省无关 OCI；其他及删除、重命名、未知 diff、手工运行均 L3。所有现有安全测试及相关专项路径门禁保留；严禁把跳过标为通过。正式发布手工执行完整 Foundation 及适用专项。外部 AI 来源仅手工触发；GitHub 交付 live 仅相关改动的 PR，确定性离线验证不变。
- 桌面 1440×900 浅色，按改动范围最少截图；保留两浏览器会话、数据恢复、权限拒绝、同源隔离、真实收据与关键失败态等功能断言。真实个人 Mac 数据及备份只在本机授权边界验收。禁止为视觉截图重复执行业务写入。
- 本地按范围运行 pnpm test、pnpm typecheck、pnpm build；依赖和核心风险变更均不得省略。耗时以实际 CI 记录为准。当前分级为保守首版，避免扩大白名单造成安全测试缺口。


Foundation CI 使用标准 Ubuntu runner，core job 包含模块状态、持久化及本机来源校验测试；application job 安装依赖、上传锁文件、类型检查、生产构建、本机 HTTP smoke test（含合法写入及拒绝跨来源写入）。

## 已观测记录
- [首次 CI](https://github.com/itangqiao/LifeOS/actions/runs/48557093333)：核心测试通过，安装成功，第三方声明文件类型报错。添加 skipLibCheck，业务代码仍为 strict。
- [第二次 PR CI](https://github.com/itangqiao/LifeOS/actions/runs/48557270978)：核心测试、依赖安装、类型检查、Next.js 生产构建通过，服务已启动；POST 返回 403，推断 Next.js 内部 URL 规范化与 Origin 不一致。
- 本轮修复改为校验实际 Host 与严格 HTTP loopback Origin，补充三个单元测试和跨来源拒绝 smoke test；[修复提交 CI](https://github.com/itangqiao/LifeOS/actions/runs/48557717334) 的 core 与 application 均通过，包括合法及跨来源写入 smoke。PR #1 提前合并旧提交，另开修复分支将已验证的树同步到 main。该防护不替代认证，禁止公网部署。

PR #2 的 CI 48558193101 已全部通过。锁文件从成功运行导入，移除临时日志传输步骤，CI 强制 frozen 安装；锁定依赖后的 CI 48558465434 全部通过，PR #2 已合并。浏览器及真实插件生命周期验收仍待完成。

新增 SDK 11 项单元测试（声明、API 版本、入口路径、资源归属、依赖图），CI 还将执行示例 Manifest CLI 校验。本分支合计 26 项核心测试，PR #3 CI 48559152218 完整通过，已合并。

本轮新增 9 个插件包/脚手架测试，合计 35 个；CI 增加 create → pack → inspect smoke。PR #4 CI 48559836447 完整通过并合并。浏览器及真实运行生命周期未验收。

本轮新增 9 项文件 Supervisor 测试，合计 44 项；CLI smoke 扩展到真实 install/list/plan/uninstall 和空安装目录检查。新 CI 待验证；浏览器、真实运行及数据库未验收。

PR #5 首次 CI 48560646492：application 全部通过，core 42/44；两项因 install 同步抛出错误而失败。已统一为 async 安装入口，新增 7 项事务中断/恢复测试（合计 51 项）；修复后 CI 48561274191 全部通过，PR #5 合并。

本轮新增 4 项 Web 策略测试，共 55 项；application 增加 /plugins 页面与 HTTP 包检查、错误来源、哈希绑定、实际安装、卸载二次确认及残留检查。新 CI 待确认，真实浏览器点击与视觉验收尚未执行。

PR #6 CI 48562062709 全部通过并合并。新增 6 项启停/预览测试，共 61 项；HTTP smoke 验证禁用、开启、过期令牌和预览访问。CI 单独安装固定 Playwright 1.56.1 + Chromium，真实执行文件选择、检查、安装、启用、源码预览（脚本只显示文本）、停用、保留数据卸载。新 CI 尚待确认；不代表完整视觉验收。

PR #7 首次 CI 48563587402：core 61 项测试、CLI、类型检查及生产构建通过；Playwright 1.56.1 安装 Chromium 因 ubuntu-latest 指向 Ubuntu 26.04 而失败。固定 CI runner 为 ubuntu-24.04，保留 node:test + Playwright，不引入 Vitest。CLI smoke 新增 status/enable/disable；浏览器 smoke 增加写入测试业务文件、保留卸载、重装读取、错误确认阻断、正确确认清除及残留检查。修复后 CI 待确认。

PR #7 最终 CI 48564578423 全部通过，日志确认 Chromium plugin interaction, retention, reinstall and purge smoke passed，已合并 ac7f491。第十一轮新增 3 项独立来源 HTTP 安全测试（合计 64 项），浏览器 smoke 增加独立页面真实渲染、sandbox、脚本拦截、外部图片子资源拦截、停用及卸载后新请求拒绝。新 CI 待确认。

PR #8 首次 CI 48565763711：64 项核心测试、CLI、类型、生产构建、Chromium 安装及 Web 生命周期通过；浏览器在外部资源 request 事件计数（1 !== 0）失败。request 事件并不能直接证明目标服务器收到请求。本轮增加真实临时接收端、正向对照和图片 naturalWidth 检查，以实际接收数为依据；新 CI 待确认。

PR #8 CI 48566954891 全部成功，日志确认 Chromium isolated static page、retention、reinstall、purge smoke passed，已合并。第十三轮新增 4 项服务健康测试（共 68 项）；CI 使用统一启动器，检验健康 API/UI、端口占用拒绝、SIGTERM 后两服务不可访问，并保留原生命周期验收。新 CI 待确认。

PR #9 首次 CI 48568445192：68 项核心测试、CLI、frozen install 通过；tests/plugin-service-health.test.ts 的 HeadersInit 类型错误，构建与 Chromium 未执行。已显式标注 HeadersInit[]，新增 5 项离线 OCI 参数计划测试（共 73 项）：固定限制、审批绑定、拒绝非 digest/非法镜像、拒绝额外能力及资源、稳定容器标识。新 CI 待确认；未启动 Docker。

PR #9 最终 CI 48569284462 全部成功，73 项核心测试与统一启动、端口冲突、关闭及 Chromium 通过。第十五轮新增 8 项 OCI adapter 单测（共 81 项）：digest/platform/volume、Hub 名称、退出状态、配置拒绝、超时/丢失创建回复、清理失败/所有权、无效审批及有限命令输出。独立 oci-experiment job 准备官方 hello-world 测试镜像、提取 digest、运行实验并检查实际退出输出及容器残留。新 CI 尚待确认；真实隔离负向测试后续补齐。

PR #10 首次 CI 48570773046 core 和 oci-experiment 通过，application 因 NODE_ENV 类型缺失失败。第十六轮修复，新增 5 项收据测试和 1 项创建前写入/丢失回复测试，共 87 项；真实 OCI job 增加收据持久化、退出码和显式恢复检查。新 CI 待确认；本轮恢复 CI 检查已清理记录，真实崩溃孤儿的恢复验收待后续。

PR #10 CI 48571767694 全部成功，87 项核心与真实 OCI 执行/收据/显式恢复通过。第十七轮新增 4 项快照测试（共 91 项），验证缺失目录、锁内查询及摘要字段、100 条限制、损坏拒绝；Chromium 增加记录筛选和搜索。OCI job 新增 SIGKILL 独立 writer 并恢复实际未启动容器的 fixture，模拟确认后解除遗留锁，再使用真实 CLI 恢复及复查。最新 CI 待确认；不是实际执行中断的完整验证。

PR #11 CI 48572965491 全部通过，日志确认 OCI interrupted writer and real orphan recovery passed。第十八轮新增 5 项审批测试（共 96 项），真实 hello-world smoke 扩展批准、运行、撤销、拒绝新运行；可信 BusyBox fixture 使用固定计划与测试命令验证 UID/GID、CapEff、NoNewPrivs、空路由、无 Docker socket、只读根和 /tmp 写入。此 fixture 不是完整 adapter 隔离或实际运行中断验收，新 CI 待确认。

PR #12 CI 48574714895 全部成功，日志确认 OCI in-container policy isolation smoke passed。第十九轮新增 4 项审批快照测试、1 项运行收据兼容/关联测试、1 项 adapter 审批/退出状态测试（共 102 项），真实 OCI job 检查撤销记录与执行收据审批 ID 一致，Chromium 增加权限 Tab 筛选搜索；新 CI 待确认。

PR #13 最终 CI 48575692013 全部成功（102 项核心及 application/oci-experiment）。第二十轮新增 4 项 stop 所有权/状态/并发清理测试、1 项锁内指定收据读取测试（共 107 项）。OCI CI 使用官方 memcached:alpine 当前 digest，经实际运行入口验证活动容器停止与 writer 清理；另杀死真实执行进程组并验证容器仍运行、遗留锁、显式恢复及残留清理。仅隔离 fixture 确认 writer 死亡后人工解除双锁。新 CI 待确认；不代表生产 daemon 安全或持续服务支持。

PR #14 最终 CI 48576887626 全部成功，日志明确 OCI active stop and writer cleanup passed 与 OCI actual execution interruption and running orphan recovery passed。第二十一轮新增 7 项核心测试（共 114 项），覆盖 daemon baseline、安装准入、默认停用、审批变更、卸载条件、未决收据及不支持配置；真实 OCI CI 扩展 managed hello-world 完整生命周期及残留检查。新 CI 待确认。

PR #15 首次 CI 48578036455 核心 114 项通过，OCI managed smoke daemon baseline 失败。依据 Docker API/Moby 定义修正 CpuCfsQuota 字段，仍要求所有资源条件。新增 2 项测试（共 116 项）：只读摘要字段/审批状态与静态同名冲突拒绝；Chromium 增加动态工具 Tab 查询搜索。新 CI 待确认。

PR #15 CI 48578851968 全部通过，日志确认 OCI managed tool installation, approval, execution and removal passed。第二十三轮新增 4 项核心测试（共 120 项），覆盖丢失创建回复后的移除证据、恢复证据持久化和非法证据拒绝、只读摘要脱敏；更新真实未启动孤儿/运行中孤儿/缺失记录测试，并增加真实 managed 执行中断→人工确认解除测试隔离锁→恢复→停用→撤销→卸载登记。新 CI 待确认；无用户本机测试。

PR #16 CI 48581067211 全部通过，日志确认 OCI managed crash recovery and uninstall passed。第二十四轮新增 5 项核心测试（共 125 项）：混合目录与敏感字段剔除、父子/传递影响和卸载阻塞、状态区分、重复/缺失/版本/循环拒绝及超限拒绝；Chromium 增加实际静态包和 managed fixture 同页、类型筛选、影响详情及搜索。新 CI 待确认，浏览器 fixture 不执行 managed 镜像。

PR #17 CI 48582320030 全部通过，125 项核心、应用及 OCI 回归通过。第二十五轮新增 6 项核心测试（共 131 项）：官方来源/元数据、固定请求与排序去重、部分/全部失败、响应限额、报告转义/时间窗口及真实文件 Supervisor 生命周期；Chromium 使用固定 fixture 验证业务插件安装、启用、隔离页面、停用及卸载。fixture 不是联网采集；最新 CI 待确认。

PR #18 CI 48583510683 全部通过，131 项核心与确定性情报浏览器生命周期通过。第二十六轮新增 5 项核心测试（共 136 项）：原地更新保持身份/状态/卸载计划、失败保留旧页、过期内容、采集期间停用与 Manifest/资源限制。Chromium 使用固定 fixture 刷新已启用情报页并重新打开。另增非阻断 intelligence-live-probe 实际调用公开 GitHub API 的采集 CLI、包 inspect 与四请求状态检查；以步骤日志判断真实联网结果，外部可用性失败不能被总 CI 成功掩盖。最新 CI 待确认。
