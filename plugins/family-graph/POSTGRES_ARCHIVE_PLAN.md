# 家谱 PostgreSQL 档案计划（未接入生产）

基于 C-24/25 资源契约与已合并的 D #35（196c22a），本文件和 postgres-archive-plan.ts 是模块私有预研。正式 namespace 归属、连接 broker、角色授权、迁移及事务仍须 D 确认。不要将本计划直接注册为迁移，不创建真实资源，不改静态 Manifest。

## 单档案模型
每个已授权家谱资源使用 Kernel 绑定的专属 schema，表名候选 family_archive_v1，唯一 slot=1；archive 为最大 128 KiB 的 bytea，避免 JSONB 改写规范 UTF-8 字节；revision 为宿主生成的非复用 opaque 版本。候选版本语法与 resource-port 一致（额外拒绝不能无损编码的字符串），数据库采用 C collation 作精确比较。宿主负责版本不复用，包括重装后的版本隔离；SQL 的等值条件本身不能保证该性质。

- 初始化：管理员在已批准的迁移内 CREATE-only，显式 INSERT，一行已存在则失败；不自动认领、upsert、DROP 或重置。
- 读取：严格接受单行、合法版本及规范字节；空行、损坏行或非规范旧档案失败，禁止静默初始化。离线旧档案迁移继续使用既有显式校验。
- 编辑：从 resource-port 取得已验证候选，宿主锁定实例/权限/生命周期，提供新版本，参数化 UPDATE WHERE revision = expected；零匹配返回竞争候选，真实 missing/授权失败仍由宿主确认。RETURNING 匹配只证明语句执行，必须等待事务提交；断线或提交未知按 outcome-unknown 处理，重新读取且不自动重试。
- SQL schema 拼写检查不是资源所有权验证。所有值通过参数绑定，禁止从浏览器传 schema 或数据库凭据。生产适配器需使用 D 提供的受限连接，限定读写操作；迁移和保留/清除由宿主管理。

## 验收
新增 5 项纯 Node 测试：namespace/固定表、初始化及 CAS 参数、非规范字节与非法版本、读取严格性、语句结果。独立资源 CI 增至 17 项；完整家谱 CI 增至 60 项（均待新 head 实测）。这些测试不执行 PostgreSQL SQL，也不证明生产事务。待 D 发布 broker 和迁移契约后，须在隔离真实 PostgreSQL 验证 DDL、字节往返、跨连接并发、权限/停用竞争、重装保留及提交未知恢复，再决定正式迁移。
