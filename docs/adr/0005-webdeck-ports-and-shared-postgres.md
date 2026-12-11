# ADR 0005 — WebDeck 多宿主与共享 PostgreSQL

2026-12-11；状态：提议，用户已确认产品方向；具体依赖与生产契约待验证。关联 #122。

选择现有 React/Next.js/TypeScript/pnpm，单一 WebDeck 业务 core/ui/server，通过注入适配器进入 LifeOS、独立网页、MV3 及 Tauri。PostgreSQL 17 是权威数据；同一实例内独立 DB、最小角色与迁移，客户端缓存非权威数据。剥离后 LifeOS 入口可继续连接同一权威服务，不形成双写数据岛。P0 首版必须真实跨设备共享与冲突处理。独立服务对外只开放认证 WebDeck API，保留现有 Shell 回环访问。

替代方案：Vue 重写增加维护和双组件；IndexedDB 主库增加多设备冲突与同步复杂度；整站 fork Homarr 带来大量集成/依赖和另一套安全模型；纯 iframe 嵌入不能自动保证内存降低。优先局部复用 Homarr/Mue、成熟拖拽库，验证不满足则有限自研业务适配。扩展/Tauri 共享 React 静态产物，避免加载 Next 工作台。

后果：需要独立身份认证、角色/迁移、版本与幂等 API、真实双设备验收、备份和共享引用卸载。复用现有内部 DB 安全契约但不扩大通用权限；未通过选型/安全/性能门禁不得发布。参见 [WebDeck 专项](../workstreams/webdeck.md)。
