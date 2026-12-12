# 窗口 A · #98 AI 情报产品化（第一轮）

2026-12-11。固定 main 1d0e79faf55211cf26513bcc279a5a73a690d2f0，#96 后续已合并；基于独立分支，不触及 Core Shell、根依赖、全局文档、D 的授权、采集及发布链。保留七项排除。以 #96 PRODUCT_ACCEPTANCE 为验收门禁。

## 变更
- A-01/02：现有沙箱报告加入主题导航与原生 radio 主题筛选；保留官方证据、日期精度、候选与失败状态。无需新脚本、依赖或沙箱扩权；独立离线日报同步注入相同筛选样式。
- A-04：复用 historyIndex/buildDailyDigest/reviewDigest，最近归档日保持原展示，另提供最近 6 个有观测的历史日展开详情（每日至多 20 候选，保留候选计数与截断提示（上游最多 200 条））；保留 30 日统计。收件箱最近 30 条默认展开，空态保持。无新写入、通知、数据源或归档格式。
- 新增历史读取/转义测试及既有 Playwright fixture 的筛选、历史展开、空收件箱操作；当前代码候选，CI 及截图待验证。真实用户档案、本机 Worker、08:00 未访问。旧安装须重新生成报告才能看到变化。

## P0 Todo
- [ ] 固定 head 的类型、构建、核心测试及 Chromium 结果；必要修复后交 Core。
- [ ] 与 Core 协调正式宿主工作区组件及固定可信来源链接；当前片段链接在静态文档内，官方证据 URL 保留可复制，未开放沙箱外链或任意 API。完整日期检索与真实任务反馈联动仍未完成；A-01~04 不标 V。
- [ ] 与 D 实测专用 PG17 Worker、08:00 日报及幂等入箱；仅用户真实环境确认 A-05。

## P1/P2
- P1 A-06 外部通知仅独立授权后实施。P2 暂停。

本轮变更记录由本文件承接，Core 统一合并至 CHANGELOG/ROADMAP/HANDOFF。

## 第二轮（2026-12-11）
- e7a5d26 Foundation 48732476489：core 149804969526 旧断言禁止所有 anchor，新增固定片段导航触发；收紧为只允许预期片段 anchor，仍禁止脚本及外部链接。application/OCI 成功；live 149804970089 官方 GitHub 四请求 HTTP 403，独立来源故障；Kernel 48732476419 成功。业务 48732476670 查询时运行中。新提交待 CI。
- 新增 product-workspace.ts 纯业务投影（既有 historyIndex/buildDailyDigest/attemptReport；按日期计算、候选与证据独立、来源状态与精度、固定官方链接、失败不伪装旧证据）。新增 IntelligenceProduct 原生列表详情、日期、主题、文本筛选和分页；需要 D 固定 GET /api/intelligence-history 及 Core 挂载，当前未接入正式路由。#104 独立原生收件箱复用，不新增收件箱 API。无共享 Shell、根锁、授权或采集变更。
- D 接口：GET 无参默认北京时间今天，或唯一 day=YYYY-MM-DD（拒绝其他、重复或未来日期）；固定静态 store/.kernel-daily 的 product-history/membership-history/review，复用现有读函数、私有路径及启用门禁、catalog lock；目录不存在返回空数组，损坏/锁冲突 503、停用 403，无缓存。调用 buildIntelligenceProductView(products,members,day)，复用 reviewDigest 对 view.digest 的候选读取，返回 {...view,reviews:Object.fromEntries(rows.map(r=>[r.candidate.id,r.state]))}。不接收路径、URL，不写入任何档案；最多 366/200 次尝试的既有边界、每日 200 候选、单次最后观测原有索引边界，客户端每页25。历史日期覆盖所有保留观测日。D 负责固定 API 门禁，Core 挂载 IntelligenceProduct 并传入刷新 revision，保留静态兼容报告、现有任务、#104 收件箱。
- P0 继续：CI、D 真实接口、Core 工作区挂载、浏览器日期/筛选/来源/失败/停用验收、刷新闭环与真实 08:00 Worker。A-01~05 均未标 V。P1/P2 暂停。

## 第三轮（2026-12-11）
- #105 e823f18 Foundation 48733078064（core149806813620：425/425，live149806813609 五请求成功）、Business48733077852、Kernel48733077842 全成功，合并 e9363255661d0fe56f7ad4bb48235c12009c1a21。之前 403 保留历史记录。
- D #109 6c4823b 已实现固定历史 GET、日期、私有目录、catalog/daily 锁、审阅读，沿用它；本分支叠加 D，只加入业务专属深链接 /apps/ai.intelligence/history 与既有安装状态门禁、原生组件复用、独立 Playwright 真实 HTTP/私有临时档案 fixture。无新增 API/收件箱/共享 Shell/根锁；Core 可在主应用直接挂载 IntelligenceProduct 并保留深链接，统一页面由 Core 负责。
- 专项验证：1280/390/320，真实日期、主题、搜索、详情、官方链接安全属性、转义、空态、非法请求、跨站、忙锁及恢复、停用门禁。CI 尚未完成；只用虚构归档，未访问用户本机，不可标 V。D #109 合并后本 PR retarget main，Core 统一集成并复验根入口及刷新/收件箱。P0 继续；P1/P2 暂停。

## 第四轮（2026-12-11）
- #109 固定 head 148f9f116d9b4999b4632ed4dcbf7df2676c0b2f，Foundation48733977535 四 job 成功（core149809774930 439/439），Business48733977386、Family48733977373 成功。#104 收件箱已合并 cc9bb7d，原 CI 423/423。
- #111 ef5a6f6 独立真实 Chromium 48733871784 job149809425997 日志确认 1280/390/320、日期/筛选/官方来源、真实 HTTP 非法输入、跨站、忙锁恢复及停用门禁通过。此证据基于旧 D 6c4823b；D 最新头历史接口文件未改变，新增主线同步。现以双父提交吸收 D 最新整树，仅保留 A 自有文件，并追加同一真实临时归档候选与现有 inbox 收据 ID/日期/标题一致、重复投递幂等、两个实际路由与返回主入口及禁用验证；新 head CI 待验。
- #107 c7cf8b1 Foundation48734078724、Business48734078726 成功，job149810120341 实际收件箱 fixture/移动/筛选/停用通过；当前主入口只挂载 inbox 与任务/报告，尚无历史 Tab；Core 独占公共 Shell，需完成挂载并联合浏览器实测。保留独立深链接，暂不改 Core。
- 合并顺序 #109（D/Core）→ #111 retarget main 并复验 → Core 主入口联测。仅剩上述 P0 与用户本机实际 08:00 日报；暂停所有新增功能。

## 第五轮（2026-12-11）
- #111 35169c1 Foundation48735080882 四 job 成功；push Chromium48735074292 job149813402229 桌面同候选通过、390px 收件箱横溢出；PR Chromium48735080797 job149813424151 在 Playwright apt 安装时 Microsoft 源 403，未到业务测试。保留失败证据。
- 本次同步合并后主线 06f624d30f91a49c86860a7abf9541f136169e62，保留 Core 现有 CSS 与所有并行成果；仅修改 A 所有的收件箱/历史深链接布局，允许工具栏、标题、长文本换行，继续原三视口严格横溢出断言。CI 固定 Playwright 1.56.1，先下载 Chromium 并实际启动探测，缺库再走签名校验的原安装器；真实浏览器仍必须通过。联合测试增加 Core 正式收件箱 Tab 读取同一收据。未触及共享 Shell、API、授权、Worker、依赖。
- Core 正式历史 Tab 仍由 Core 挂载；新 head CI 待确认，合并前保留 Draft。用户本机 08:00 验收未执行。仅修复 P0 缺陷，停止新增功能。