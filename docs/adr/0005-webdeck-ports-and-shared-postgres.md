# ADR 0005 — WebDeck 多宿主与共享 PostgreSQL

## 最新决定：宿主收敛，替代多宿主方案
2026-12-12 WebDeck 标准插件重构第一切片（#122）：基于 #130/#132 固定头 4a0d34d，保留现有注册包载荷、认证、PG schema、数据和 SDK 安全。生产 WebDeck 启动仅接受 LifeOS launcher IPC、固定回环、明确 HTTPS parent 和实际有效安装；每次 HTTP 请求重新读取同一 Supervisor activation，停用/卸载后拒绝新的 API/资源请求；移除独立页面根入口、工作台外链回退和 npm 独立 start。隔离 HTTP/浏览器 fixture 保留以验证历史安全与业务行为。尚未完成原生组件/宿主认证迁移、统一依赖构建、资源归属和完整服务删除；本切片不能称标准插件完整交付。新增真实联合 Chromium 候选检查两宿主页同步、直接入口拒绝、停用 API/资源拒绝、重启持久化。实际 CI 待验；本环境 GitHub DNS 不通、无用户本机权限，不宣称测试通过。P0 下一步核验依赖 PR、真实 CI、修复，随后迁移 UI 与认证/API，待安全等价验证后删除冗余网关、进程、配置和锁；P1/P2 暂停。


2026-12-11；状态：提议，用户已确认产品方向；具体依赖与生产契约待验证。关联 #122。

选择现有 React/Next.js/TypeScript/pnpm，单一 WebDeck 业务 core/ui/server，通过注入适配器进入 LifeOS、独立网页、MV3 及 Tauri。PostgreSQL 17 是权威数据；同一实例内独立 DB、最小角色与迁移，客户端缓存非权威数据。剥离后 LifeOS 入口可继续连接同一权威服务，不形成双写数据岛。P0 首版必须真实跨设备共享与冲突处理。独立服务对外只开放认证 WebDeck API，保留现有 Shell 回环访问。

替代方案：Vue 重写增加维护和双组件；IndexedDB 主库增加多设备冲突与同步复杂度；整站 fork Homarr 带来大量集成/依赖和另一套安全模型；纯 iframe 嵌入不能自动保证内存降低。优先局部复用 Homarr/Mue、成熟拖拽库，验证不满足则有限自研业务适配。扩展/Tauri 共享 React 静态产物，避免加载 Next 工作台。

后果：需要独立身份认证、角色/迁移、版本与幂等 API、真实双设备验收、备份和共享引用卸载。复用现有内部 DB 安全契约但不扩大通用权限；未通过选型/安全/性能门禁不得发布。参见 [WebDeck 专项](../workstreams/webdeck.md)。

## W0 实测决策
W0 6453ce8 已通过：Foundation 48766994729（455/455、类型/构建/application/OCI 成功；独立 AI probe HTTP403 保留），W0 48766994706/job149921131863 六组真实 Chromium pointer/keyboard、390px无横溢出、零外联；artifact16513677948（23文件、12截图）。gzip 76050/78160/78388 B，1000收藏/100当前渲染首屏中位42.4/55.8/42.1ms、JS heap 18.0/28.0/14.8MiB；Homarr 200/1000项 p95 2.253/6.927ms。仅实验切片，5次首屏、单次JS heap非RSS，Mac多标签、完整产品预算待验。选定 dnd-kit@6.3.1/sortable@10.0.0/utilities@3.2.2 + CSS Grid，Homarr c2a11834 三纯算法文件为 W2 局部复用范围（移植保留 Apache-2.0、上游来源和许可；未 vendor），Mue 仅参考。
W1 初步使用已验证的 DatabaseSession + 参数化 SQL / pg 驱动候选，避免提前引入 ORM；生产依赖、认证与部署仍待验收。
