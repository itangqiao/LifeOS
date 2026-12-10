# 窗口 B — 动态网络诊断预研

2026-12-11 · B-15 · feat/network-dynamic-job-plan
静态前置：PR #21 已由集成窗口合并，main d03991106a7fca36dccb41dcb27a1d8ab07acd28；#48 已核实相对 main 仅 14 个动态增量文件并调整 base 为 main，原 head 不动。历史：恢复分支两组 Push CI 48601036629、48601036684 均成功。B-12A 正常快进原分支成功，PR #21 新的 Foundation / 专项 PR CI 48605690582 / 48605690340 均完成，确定性及专项成功（独立 AI live probe 失败）；该描述为上一轮检查点。禁止重复合并恢复分支。

## 实现
- 复用 monitor-config.ts、固定目标列表、公共 IP 校验；新增纯函数 job-plan.ts 与 3 项 node:test，手动/定时意图、15–1440 分钟间隔、明确代理与出口、受限 trace、阶段及 HTTPS 采样上界、规范请求 SHA-256。
- 阶段预算仅给可直接计算的 HTTP 请求数，DNS/TLS/路由探测总包数留空；采样上界不含其他阶段。输出始终 blocked-pending-kernel-contract。权限意图为插件内部预研命名，不是 SDK 能力、批准或实际进度。无新 CLI、UI 执行入口、进程、调度、文件写入、HTTP 路由及外部请求。
- 当前 main 的 managed.* 仍为离线执行；D #35 在途实现混合依赖与资源事务原型，不授予联网许可。静态插件启用和外部 monitor-cli 启停保持独立。

## B-13 两项任务
- B-13A：核实 #48 预检 head 67f6828 的 Foundation Push 48605935243 和网络专项 48605935327 全部通过；#21 尚待集成，保留堆叠 base，不执行 main 合并。
- B-13B：job-view.ts 由规范请求重新计算只读阶段投影，所有阶段 blocked、progress=null；job-editor.ts 提供纯配置草稿、字段错误、关闭项排除、规范请求往返与理论每日运行上界。新增 4 项测试；未挂载 UI、未注册定时器、未触发探测。当前 head CI 待核实。每日次数仅理论频率上限，不承诺实际运行或可用额度。
- D #35 当前 head 3906ad2 为混合卸载协调器原型，仍无联网许可；保持动态执行 fail-closed。

## B-14 两项任务
- B-14A：仅开发预研的独立 loopback 页面（`node --experimental-strip-types plugins/network-diagnostics/prototype/cli.ts --preview-only`），随机本机端口、明确预检按钮、复用 job-editor 及 job-view、字段错误、阶段/预算展示、实际执行按钮禁用。服务只处理本地 GET/同源 POST，限制请求 4 KiB，CSP、no-store、拒绝未知或重复字段，无持久化、脚本、生产 Next 路由、远程请求或诊断执行。新增 2 项单测及独立 Chromium 预研交互用例，复用网络专属 workflow。
- B-14B：job-receipt.ts 内部纯 fixture 收据投影，绑定请求 digest、声明 run/install/approval ID，校验顺序、时间、计划阶段和终止状态。取消中断保留未完成状态；拒绝伪造字段、跨任务与过早完成。始终 executionAuthority=false、source=untrusted-fixture，不作为真实收据、权限或生产进度。新增 4 项单测。当前 head CI 待核实。
- B-13 head 1738b08 核实 core/typecheck/build/OCI 与 application smoke 均通过，专项 48606564692 尚在执行。#21 Ready / bd68deb，main 2343845，#48 base 保持静态分支。D #35 c4bc3a0 仍待集成，未授予联网运行契约。

## B-15 两项任务
- B-15A：独立预研页面增加 /history 与 /history/detail，固定四种模拟运行（运行中、完成、失败、取消），状态筛选、阶段详情、可展开事件记录；仅 GET，严格查询参数、未知 ID 404。无真实历史文件读取、无真实运行状态，明确样例。
- B-15B：纯 lifecycle 预检复用严格 fixture 收据模型，区分取消候选、停用/卸载候选和实际授权，所有 executionAllowed=false，terminalConfirmed=false；页面操作均禁用。新增 2 项测试、扩展既有 Chromium 脚本；本轮 CI 待核实。
- B-14 333da31 Foundation 48607170764 四项全部通过；专项 48607170623 静态生命周期成功，原型 POST 后等待 60 次预算超时。推测 no-referrer 使表单 Origin 变为 null；改 same-origin 保留精确 Origin 校验，浏览器断言 POST HTTP 200，新增真实 loopback HTTP 负例测试，修复效果待新 CI。
- #48 base 已改 main，未合并 main、未强推或改变旧 PR；D #35 仍为受控卸载范围，动态联网授权待确认。

## 待 Kernel / 集成窗口确认（建议，非已存在接口）
1. 权威执行许可：绑定插件安装 ID、版本、规范请求 digest、实际运行位置、批准 ID、允许目标/代理/工具及最小资源范围。每次调度及执行前重新核验；由 Kernel 提供可信授权，禁止消费预览结果作为许可。
2. 调度与真实进度：持久任务登记、最短间隔、单档案互斥、运行 ID、可核实阶段收据与取消。停用首先阻止新任务，等待实际活动任务收据终结后再确认；不能由静态 iframe 触发本机命令。
3. 权限隔离：宿主网络诊断和容器网络诊断分别声明执行位置；禁止将离线 OCI profile 直接扩大为特权宿主网络；禁止自动 sudo、通用命令、任意路径和凭据读取。Globalping/RIPEstat 与私人地址披露各自明确授权，后续独立扩展。
4. 资源与通知：档案和事件作为专属业务资源，默认保留、二次确认清除；报告/运行临时文件分类，复用公共事件消费者幂等 ID。迁移已有外部 .lifeos 私有档案须另行授权；禁止静默搬移、删除或上传。

## 验收与 TodoList
- [x] B-12 纯预检及输入校验，完整 Push CI 通过；无真实执行。
- [ ] B-13 专项 CI 完整结果；B-14 原型/收据 CI 与浏览器验收。
- [x] 静态 #21 已合并 main。
- [ ] #48 新 base 完整 CI 与原型/生命周期审查，禁止重复合并静态内容。
- [ ] Kernel 权威联网许可、调度、停止和资源契约；届时新建真实执行适配与动态 UI PR。
- [ ] 实际用户本机网络、代理、工具/API、双主机验收，区分固定 fixture 与真实外网证据。
当前动态交付依赖公共契约，尚无法承诺完成轮次。静态版本已入主线；真实网络验收仍独立。
