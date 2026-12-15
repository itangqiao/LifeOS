# LifeOS 开源复用专项审查（2026-12-11）

状态：审查建议与分级实施计划；未安装依赖、未部署第三方服务、未改运行代码，未授予新权限。基线 main `0c41dad1358484a1d37aaf689eaeec5f26647b46`，Git tree `6ee44f9141224108a111f0424825cd1ea1c44e16`，递归树 449 个条目（含目录；未截断）。覆盖仓库各主要区域清单、产品/路线图/交接、根 package.json 和代表性源码；不是逐文件代码审计或候选组件实机验收。候选精确版本、依赖许可、安全公告、部署成本、升级兼容性仍须各实施 PR 验证。

## 目标和约束

复用优先顺序：现有实现与成熟库 → 配置/扩展 → 有界适配独立服务 → 有收益的局部二开 → 自研。保持 Next.js App Router + React 19 + TS + Tailwind、1Panel 风格、插件/DLC、父子依赖、独立启停与物理卸载，默认保留业务数据、清除需二次确认。七项业务排除以 PRODUCT 为准。首期仅可信个人自托管，禁止扩大公网/任意命令、任意代码、任意 URL/SQL 等权限。先做可用业务闭环，再按需求建设通用能力；不为减少代码行数重写通过验收的模块。

## 证据与决策矩阵

| 区域 | 基线证据 | 候选与决策 | 验收/触发条件 |
|---|---|---|---|
| Shell/UI | package.json 运行依赖仅 Next/React/React DOM/Lucide；src/features/plugin-management/components/plugin-center.tsx、src/features/home/components/workbench.tsx 自有状态与组件 | shadcn/ui 增量接入，TanStack Table 仅复杂表格；保留视觉与交互设计 | 先单个 Tab/对话框/表格，React19/Tailwind4/Next16 构建、键盘/移动端/焦点、二次确认回归；#78 合并后再改共享组件 |
| Kernel/任务 | plugins/ai-intelligence/src/daily-task.ts 三阶段；#78 head 02f4af4 的 kernel-intelligence-task.ts 已有 receipt、计划、观察、取消、恢复和执行入口 | 保留 #78；pg-boss 是 PostgreSQL 上的调度/队列首选，避免另造调度系统；Graphile Worker 仅备选 | 先真实单次任务通过；选定稳定版本后隔离 PG 测试 cron、重试、重复投递、宕机恢复、取消信号与业务幂等；同一任务权威状态与授权，不建并行任务中心 |
| Kernel/身份 | src/supervisor/kernel-resource-grants.ts 绑定资源授权；web-policy.ts 本机边界 | Better Auth 为认证候选，比较 Next/Drizzle 适配；认证会话仅提供主体 | 单用户引导、禁开放注册、会话撤销、CSRF/Origin、防越权；每次执行仍校验真实安装实例、revision、授权、drain、任务状态 |
| Kernel/数据库 | database-transaction.ts 使用固定连接与受信事务；database-namespace.ts、database-archive.ts 和 grant 已实测 PG | PostgreSQL 保留；优先评估 pg 驱动及 Drizzle 对普通业务 schema/迁移的适配；受信 Broker、CAS、审计和授权 SQL 保留 | 真实 PG 隔离测试、固定客户端、独立角色、回滚/提交未知、迁移备份；ORM 不代替权限检查，#60 暂停独立 SQL |
| Kernel/运行时 | oci-adapter.ts 已使用 Docker CLI，runtime-policy、run-receipts、catalog-removal-coordinator 等记录精确归属 | Docker Compose 管理已审查的固定自托管基础服务；Docker Engine 继续负责 OCI；现有 adapter 保留 | digest 固定、受限容器、健康观察与授权分离、清理仅归属资源、无 Docker socket 暴露给插件；不把 compose down -v 作为卸载；不可任意导入 Compose |
| SDK | packages/plugin-sdk/src/index.ts 122 行，明确 schema/依赖图与资源身份 | 现有小型校验器保留；Zod/JSON Schema 仅在实际 schema 复杂度或跨语言需求出现时评估 | SDK v1 兼容、所有旧负向 fixture、独立 CLI/打包；不重构纯为换库 |
| A 采集 | chatgpt-notes.ts 有固定 URL/标题日期模型；daily-task.ts、source-memory、history、local-inbox 已有业务链 | Cheerio/parse5 优先小样本解析比较；Changedetection.io 独立服务仅遇到采集维护成本明显时接入；保留官方证据/历史/确认/日报语义 | 真实或脱敏 fixture 对照日期、标题、版本、空结果/异常、来源失败保留；外部服务固定白名单、私有凭据、不泄露完整报告 |
| B 诊断 | route-trace.ts 已执行并解析 NextTrace/MTR；curl、globalping、ASN、reverse-evidence、monitor.ts（56 行）及 history 已有 | NextTrace/MTR/curl/Globalping 继续复用；GlobalTrace（基于 Globalping MTR）优先对比缺口而非重写；Uptime Kuma 可选独立服务，ECharts 仅有交互趋势需求再上 | 实际本机/代理/IPv4/IPv6/双主机授权验收；探针不等于本机回程，Kuma 接口须证实稳定；远端目标与日志隐私；保留原始证据/阈值规则 |
| C 家谱 | layout.ts Graphviz 适配、prototype/client.js 独立 SVG/编辑；已有 relationship.js、备份、地区对照 | 继续固定 relationship.js 和 Graphviz；React Flow 作为正式交互前端的候选；Family Tree CN 参考交互 | #81 先独立合并；80 人/160 边 fixture、双向查询、地区对照、歧义、移动端、数据兼容；独立前端 CSP/权限未解决前保留现有编辑器 |
| 测试/部署 | node:test、Playwright、真实 PG/OCI CI 已存在 | 保留现有测试；Compose 仅在自托管交付需求出现时引入；不迁移 Vitest 或全量框架 | 按变更范围验收、无真实私有数据入库/外传、版本固定和可回退 |

## 上游核查与二开边界

2026-12-11 核查上游公开文档/仓库（候选而非已选版本）：

- [pg-boss](https://pgboss.io/introduction)：PostgreSQL 队列、调度、状态取消与重试。队列取消不保证已经执行的外部副作用停止；仍需现有任务安全协议与真实 worker 取消。
- [Better Auth Drizzle adapter](https://github.com/better-auth/better-auth/blob/main/docs/content/docs/adapters/drizzle.mdx)、[Drizzle](https://orm.drizzle.team/)：认证及 ORM 候选。锁定稳定版本并核对 Node22、PG17 和 React/Next 兼容性。
- [shadcn Data Table](https://ui.shadcn.com/docs/components/base/data-table)、[React Flow](https://github.com/xyflow/xyflow)（上游 MIT）、[Cheerio](https://github.com/cheeriojs/cheerio)（上游 MIT）：优先局部接入，确认生成源码与传递依赖许可；[ECharts](https://github.com/apache/echarts)、[Zod](https://github.com/colinhacks/zod) 为按需求候选。
- [Docker Compose 健康依赖](https://docs.docker.com/compose/how-tos/startup-order)：仅用于受信服务的编排与健康状态；生命周期业务政策保持在 LifeOS。
- [1Panel](https://github.com/1Panel-dev/1Panel)、[1Panel App Store](https://github.com/1Panel-dev/appstore)（上游 GPL-3.0）：学习 UI、应用包生命周期和配置组织方式；不复制源码、整站 fork 或引入服务器管理业务。LifeOS 当前许可未确定，分发衍生代码前必须解决许可证义务。
- [GlobalTrace](https://github.com/nxtrace/GlobalTrace)、[NextTrace](https://github.com/nxtrace/NTrace-core)（上游 GPL-3.0）：GlobalTrace 偏远程探针展示，不能替代本机测量和双主机证据。优先 CLI/API 适配与独立使用；若二开/分发，须先完成许可证、GeoIP token、Cloudflare/Worker 部署依赖和隐私审查。
- [Uptime Kuma](https://github.com/louislam/uptime-kuma)（上游 MIT）：长期服务监控候选，需核实选定版本稳定接口、导出数据和独立资源回收能力。
- [Changedetection.io API](https://github.com/dgtlmoon/changedetection.io/blob/master/docs/api-spec.yaml)：网页差异监控候选，有 API；先核实选定版本许可证及第三方组件、部署/数据成本，保留 LifeOS 证据语义。
- [relationship.js](https://github.com/mumuy/relationship)、[Graphviz](https://graphviz.org/license/)、[Family Tree CN](https://johnhuasheng.github.io/family-tree-cn/)：前两者已在项目使用；第三者仅 UI 参考，源码许可未核实，不复制源码。

建议不整站二开 1Panel、GlobalTrace 或其他完整产品。已有业务适配器与核心安全契约继续使用；独立项目只有在明确覆盖缺口、接口/升级/运维成本可接受时集成。正式 fork 需记录 upstream commit、许可证、NOTICE、变更清单、升级/回退路径及安全边界。

## 分级实施与窗口所有权

P0（当前必须，串行门禁）
- [ ] 集成窗口审查 #78 固定最新 head 的真实 AI 刷新任务及 Web 入口；任务取消/失败保留、并发停用卸载、授权、实际 CI。#80 及 #81 按原归属独立验收；#60 暂停。用户本机三应用验收仍为 P0。
- [ ] D/集成：首个真实任务交付后，评估可信 PostgreSQL 驱动 + pg-boss 薄适配（单个 AI 日报调度），仅当持久调度实际需要；隔离 DB/稳定版本/许可证/回归，禁止生产授权提前打开。保持 #78 作为业务执行入口与权威语义。真实用户访问动态入口所需认证、authority/lease、受控通信按实际边界最小实现，Better Auth 只负责身份。
- [ ] 任何新依赖/镜像前确认使用范围、直接/传递许可、维护/安全、固定版本及 lockfile、数据归属与卸载、网络/凭据、测试及回滚；未通过就保留旧实现。

P1（主要，按实际使用触发）
- [ ] A：Cheerio 与现有解析在同一 fixture 对照；调度复用 D，Changedetection.io 仅维护负担确实存在时做隔离 POC。
- [ ] B：NextTrace/MTR/Globalping 本机与双主机实际验收；GlobalTrace 功能差距与部署许可比较，Uptime Kuma 仅在需要长期监控时试接独立服务。
- [ ] C：#81 双地区查询验收后维持当前编辑器；统一 Broker 接入，必要时 React Flow 原型，不替换关系算法或数据模型。
- [ ] 集成：实际操作痛点驱动 shadcn/ui 增量适配；公共组件/依赖锁由一个窗口提交，先 Tab/Dialog；复杂表格和趋势按需求使用 TanStack Table/ECharts。
- [ ] 需要部署时使用受信固定 Compose 配置；独立服务纳入现有插件身份、资源清单、启停/卸载与备份策略。

P2（暂停）
- [ ] 无业务需求的通用运行 profile、独立队列框架、重复离线原型、SDK/校验器重写、整站 UI 迁移、大范围图谱重写、额外监控/采集服务、整站 fork。
- [ ] 无明确收益的 Vitest 迁移、微服务拆分、Redis/Kubernetes 等额外基础设施。

## 并行协调和合入门禁

审查时 REST open pulls：#78 02f4af4 Draft（任务实现与共享 UI）、#80 42917e5（集成文档及 dev.52）、#81 d416cbc（家谱双地区）、#60 180e643 Draft（暂停 SQL）。本 PR 仅文档，不写各窗口代码、交接源文件、依赖锁或发布版本。#80 涉及 ROADMAP/HANDOFF/CHANGELOG/IMPLEMENTATION，集成窗口先完成原 I-25 交接，再将本专项增量重新核对后合入；保留其验收与版本事实，禁止覆盖旧交接。以实际最新 PR/CI 为准，快照非状态承诺。

各窗口新依赖提案须列明现有入口、替代范围、候选精确版本/许可、安全测试、备份/回退、所有权、实际用户收益；公共包、DB migration 和锁文件由集成协调。每次只替换一个可验证切片，旧接口与数据保持兼容，真实失败时可回退。禁止为减少自研而移除已验证的权限/卸载保护。此轮未运行构建、测试、候选 POC 或访问用户本机；文档 PR 由集成窗口审查后合并，未宣称任何新增运行能力。

## I-26 协调更新（2026-12-11）
#80 已合并5862d7f；#78 最新02f4af4 四工作流成功，实际403/403、真实官方采集和确定性 Chromium 执行/取消通过，合并42a436f。保留原审查快照作历史证据。候选 pg-boss 先独立 PG17 试验，再评估持续授权和调度接入；尚未改变运行依赖。#81 独立、#60 暂停。当前主线状态见 HANDOFF。

### I-27 实测更新（2026-12-11）
#83 2dd7c4d 已合并8fb6e17，真实 PG17+pg-boss@12.41.0 专项48634454525（job149466912364）实际授权worker、每日claim、撤销、schedule移除、cron、重启持久化、exclusive、共享收据、拒绝重放及排队取消成功。核心408/408。#84 56a60e4 专项48633705021（job149464197929）独立验证两个客户端竞争领取、旧plan重投拒绝、零重试、实际Asia/Shanghai cron。保留独立证据，优先单一 #83 适配，必要时将独有回归整合到同一专项，避免平行队列。直接版本已固定，传递依赖尚未纳入仓库冻结锁；生产连接/角色/worker运维、长任务过期与故障对账需明确；无用户自动任务启动。当前固定 handler 为 refresh，完整日报归档与入箱仍需 A 既有 daily-task 契约。
I-28：#87/#89 已复用 A 门禁和 pg-boss 单一处理器完成完整日报隔离验收；#88 锁定实际24包依赖（artifact16487957675），MIT/Apache-2.0/ISC/(MIT OR CC0-1.0)，原npm audit 0。#90 复用D Worker并统一两个专项冻结锁，保留根pnpm lock；移除重复部署实现。最终CI及用户环境待验，外部通知关闭。

I-28 收尾：#90 固定0c604dd 五工作流通过，Foundation48719013830 core149760532154 419/419，真实本机socket Worker48719013924 job149760532863 通过身份、重复进程、SIGTERM、重启、撤销、移除定义；真实PG17完整日报48719013878 job149760532420 通过归档/入箱/CAS及cron、每日claim。两个专项冻结24包安装及npm audit 0 vulnerabilities。#90 merge800222a，#86随之合并；#88 86f2522 原始提交为祖先（behind=0），已评论7610981467关闭重复PR，分支保留；#91 merge5439beb。#90 合并后主线两个专项48720679132/48720679113成功，Foundation48720679048已取消，家谱48720679168查询时运行；最新main回归仍待确认。#84独立证据保留，#60暂停。实际用户环境、peer认证、08:00真实运行仍待操作者部署验收，外部通知关闭。

## WebDeck #122（2026-12-11 新授权）
详细初审见 [WebDeck 专项](workstreams/webdeck.md)：Homarr v2.16.0 Apache-2.0（实际 LICENSE/package catalog 核查）、Mue BSD-3-Clause React 19（实际 package.json）、dnd-kit/RGL MIT 为主要候选；Homepage/nightTab/Tabliss GPL、Linkwarden/Karakeep AGPL 只做参考；Dashy/Sun-Panel 技术栈不同；Tabset NewTab 未确认许可不复制。固定源码 import graph、依赖/许可证、真实 POC/性能对照尚待；不添加依赖、不整站 fork。LifeOS 根目录暂无可见 LICENSE/NOTICE，正式分发或代码移植前确认许可与归属。

## WebDeck W0 实测选型
W0 6453ce8 已通过：Foundation 48766994729（455/455、类型/构建/application/OCI 成功；独立 AI probe HTTP403 保留），W0 48766994706/job149921131863 六组真实 Chromium pointer/keyboard、390px无横溢出、零外联；artifact16513677948（23文件、12截图）。gzip 76050/78160/78388 B，1000收藏/100当前渲染首屏中位42.4/55.8/42.1ms、JS heap 18.0/28.0/14.8MiB；Homarr 200/1000项 p95 2.253/6.927ms。仅实验切片，5次首屏、单次JS heap非RSS，Mac多标签、完整产品预算待验。选定 dnd-kit@6.3.1/sortable@10.0.0/utilities@3.2.2 + CSS Grid，Homarr c2a11834 三纯算法文件为 W2 局部复用范围（移植保留 Apache-2.0、上游来源和许可；未 vendor），Mue 仅参考。

## 强制开源复用审查门禁（V3）

2026-12-13 用户批准：适用于所有 LifeOS 插件及共享能力的立项、实质新增功能和引擎/存储替换；修复真实缺陷、维护已有接口、安全修复及无新增能力的文档/样式无需重复搜集同类仓库。复用已经审查过且版本、用途和风险未变的证据。此规则不授权扩大现有产品范围、平台权限、费用或网络暴露。

**G0 需求与现状。** 明确实际用户问题、必须满足项、可选项与排除项，检索最新 main、现有插件、共享能力、开放 PR 和其他窗口的交接。已经存在、已验或正在开发的能力先复用；不因热门项目而重写通过验收的功能。先列最小可交付业务闭环。

**G1 候选搜索。** 首先搜索完整成熟产品（中英文需求词、替代工具、相关项目及上游），其次独立 CLI/API/SDK，再找可抽取模块/成熟库。每个实质功能至少检索两类候选；尽可能比较三个相关方案，少于三个时写明检索边界和为何无合适候选。不要求为凑数安装无关项目。记录实际查询词、日期、候选 URL、固定 release/commit、维护/归档状态与关键源码和测试链接。Stars 仅是发现线索。README 声明、源码可见、测试源码、实测和正式验收分层记录。

**G2 决策。** 对每个能力列现有实现、候选接口与数据契约、真实缺口、直接配置/接口适配/局部二开/自研选项及取舍。必须核查代码、模型、数据、第三方组件、传递依赖许可与再分发义务；固定版本/制品哈希、上游安全公告、更新/回滚、安装/资源成本及隐私/网络/费用。未经实测的成本标为估计。平台内容及外发授权与软件开源许可独立。默认一个候选、一个权威数据源、一个任务所有权，禁止并行影子业务系统。选择自研须明确现成方案不满足的必要条件、最小范围与维护收益；无证据保留调查状态并暂停实现。

**G3 最小隔离验证。** 在临时工作区及合成或明确授权样本执行候选固定版本，先验证最小真实功能、输入输出契约、错误、取消、重启、重复提交、数据保留/恢复、升级/回滚及清理。记录确切命令、环境、版本、结果、性能、资源和失败；测试源码/模拟不得冒充实测。需调用收费或权限未知的外部接口时跳过实际调用，单独完成授权与零费用门禁。优先本机，未来 Linux/1Panel 单独验证。不得将未授权个人数据、密钥或浏览器登录态交给候选。仅因上游测试存在不能标记通过。

**G4 最小集成。** 优先通过受信固定 CLI/私有 API 或模块接口薄适配，隔离上游环境与资源，禁止任意命令/路径/URL、无界常驻服务或默认公开监听。使用统一插件注册、任务、数据归属及生命周期，不另造宿主；迁移先备份与恢复演练，原始记录和历史版本逐项对账；保留回退路径。复制/修改源码时保留许可、版权和来源，明确维护责任。按风险采用现有 L1/L2/L3 和独立 PR；实际生产替换必须通过相关门禁，未经授权不得合并。

**PR/交接记录（最小模板，已有审查可引用精确位置）：**

| 字段 | 必填证据 |
|---|---|
| 需求/现状 | 必须项、现有实现与开放 PR、实际缺口 |
| 搜索 | 查询词、日期、完整产品/接口/模块候选及固定版本 |
| 决策 | 能力对照、复用层级、淘汰理由、自研例外 |
| 风险 | 许可证与依赖、来源/网络/费用、升级与退路 |
| 验证 | 环境、命令、真实结果/未知项、证据位置 |
| 交付 | 所有权、保留数据、生命周期、影响与验收状态 |

审查状态分为 候选 / 源码符合 / 隔离实测 / 集成验收 / 正式交付；逐级标记。未完成的门禁必须显式记录，先维持 Draft。该规则为工程审查约束；本轮不新增 CI 分类器，不把文档门禁描述成自动强制检查。

首个试点：[知识精读 V3 复用审查](../plugins/knowledge-reading/docs/v3-reuse.md)。
