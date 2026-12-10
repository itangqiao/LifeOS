# LifeOS — 当前开发交接

更新：2026-12-10，第十六轮。每轮覆盖更新；Git、PR、CI 实际结果优先于本快照。

## 快速恢复
1. 读 AGENTS.md 和本文件；核实 itangqiao/LifeOS 的工作目录、git status、分支、HEAD、远端 main、在途 PR 的 head/base/draft/CI。优先读取在途分支最新 HANDOFF；保留本地未提交改动。
2. 优先修复验证及合并阻塞；只在当前 head 完整 CI 通过后按授权推进合并。
3. 按下方有序 TodoList 继续；只读必要专题文档。
4. 完成或受阻时同步 HANDOFF、受影响文档、CHANGELOG、ROADMAP、版本档案，附 TodoList；如实区分已提交、已验证和待验证。

## 检查点
- main 已合并 PR #9：803bb771c994d59f6482a02921f100fecec7f99f。
- 在途 [PR #10](https://github.com/itangqiao/LifeOS/pull/10)，草稿，分支 feat/offline-oci-adapter；代码与测试检查点 4ea0cc76773e791922a413eeaf0bc1d62446c9e0；最终 head 实时核实。
- 版本档案：[v0.1.0-dev.16](releases/v0.1.0-dev.16.md)。
- 使用远程 GitHub 提交，未读取用户本地工作区，未提交改动未知。

## 实际进度
- PR #9 CI 48569284462 完整通过：73 项核心测试、CLI、类型、构建、统一启动、端口冲突、健康检查、协同关闭与 Chromium 生命周期；OCI 纯函数计划通过。已合并。
- PR #10 首次 CI 48570773046：81 项核心测试、CLI 和真实 hello-world Docker 容器运行/退出/清理通过；application 因 spawn 环境缺少 Next.js 扩展的 NODE_ENV 类型失败，构建及 Chromium 未执行。修复固定 NODE_ENV:'production'，不继承环境。
- 第十六轮新增本机运行收据：创建前写入 pending，记录 ID/version/image、daemon ID、run ID 与容器名；结束原子更新 cleaned/uncertain，保存实际退出码；不保存 stdout/stderr。收据锁阻止合作进程并发，恢复须明确指定 run ID、二次命令确认并核对 daemon/容器名/标签。丢失创建回复保留 uncertain；恢复仅证明本次检查时不存在容器，允许重复核查。新增 6 项测试（共 87 项）及真实 Docker 收据/恢复 CI，待确认。
- 仍为可信本机操作者实验，不接入上传包、Web 或正式启停。没有 fsync 断电保证、自动解除遗留锁、独立持久授权及撤销、daemon 安全基线、迟到创建永久排除或完整动态事务联动。禁止公网和反代。

## 下一轮有序 TodoList
- [ ] 核实 feat/offline-oci-adapter 在途 PR 当前 head CI（含 oci-experiment）；修复真实 Docker 配置兼容性及验收失败。
- [ ] 完整 CI 通过后合并，更新验证记录。
- [ ] 验证新收据及显式恢复 CI，补充进程中断后真实孤儿容器、daemon 安全基线、实际隔离负向测试（非 root、无网络、只读、资源限制）；再推进独立授权/撤销与动态启停事务联动。保持实验接口，禁止任意上传代码直接运行。
- [ ] 动态前端独立来源、资源与导航隔离；Kernel broker、PostgreSQL/Drizzle 权限及归属、保留/清除、升级/回滚、审计及真实任务进度。
- [ ] 首个实际业务插件（AI 情报），后续网络诊断与亲属图谱。

## 长期决策
- 独立插件如 DLC，父子关系、依赖、独立开关、真实程序与运行资源卸载；业务数据默认保留，二次明确确认清除；共享资源保留。
- 1Panel 风格，紧凑表格、Tab、统一操作反馈与骨架屏；进度必须来自真实事件。
- Next.js App Router + TypeScript，成熟方案优先，保留 node:test + Playwright，避免无收益迁移。
- 公开仓库禁止个人数据、密钥和运行日志；当前仅本机可信开发。
- 每轮同步文档、版本、迁移影响、实际验收、已知问题及后续任务。

专题入口：README、ROADMAP、docs/ARCHITECTURE.md、docs/PLUGIN_SPEC.md、docs/SUPERVISOR.md、docs/TESTING.md、docs/KNOWN_ISSUES.md、docs/UI_GUIDELINES.md、docs/adr/0003-dynamic-plugin-isolation.md。
