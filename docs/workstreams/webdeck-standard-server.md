# WebDeck 标准插件服务边界 · 工作流 C

2026-12-12，固定 #134 ec230a0。将原 HTTP 业务请求/认证会话/PG 仓储适配迁入 plugins/webdeck/server/http.mjs，原 services/webdeck/http.mjs 仅兼容重导出，避免和 #133 正在修改的运行入口、预检、真实 PG smoke 冲突。保留现有固定 HTTPS origin、CSP、CSRF、限流、Better Auth 及角色隔离。新增认证分派及数据库读写前的激活复查，覆盖慢请求在初始校验后被停用的情况；不宣称已阻止已开始执行的事务，不能任意中断已提交写入。新增直接根入口、会话校验期间停用、请求体接收期间停用的 node:test 回归。

宿主目前只有回环访问门禁，HTTPS 网关主动剥离 Cookie；未具备可替代 Better Auth 的统一用户身份。禁止以 checkLocalRequest 代替已认证 owner，禁止直接放宽 Cookie/转发头。下一步由 Core 协调固定宿主身份契约、兼容现有用户/会话/数据和真实 PG/浏览器测试，通过后再删除冗余服务适配器及网关。当前不修改迁移 SQL、认证 schema、数据库或真实凭据；未完成本机/CI 验收，P1/P2 暂停。
