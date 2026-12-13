# 插件规范（SDK API v1，开发阶段）

SDK 源码：packages/plugin-sdk/src/index.ts；示例：plugins/example/manifest.json。
```sh
pnpm plugin:validate plugins/example/manifest.json
# 有父级或依赖时同时传入完整声明集合
```

## 已实现的声明契约

- apiVersion 必须为 1；id 为稳定小写点分命名，禁止核心/原型保留段。
- version 为稳定三段数字版本；dependencies 声明 ID + 精确版本，暂不支持范围和预发布版本；parent 声明父级。
- kind 为 native / service / tool / composite；entrypoints 为包内相对 ui/service 文件。组合模块无执行入口。入口校验仅检查字面路径，安装时仍须校验实际文件、链接和包边界。
- capabilities 是已知能力请求，声明绝不授予权限。未知字段或能力拒绝。
- resources 为 kind/key/retention；资源逻辑标识以插件 ID 命名空间隔离，禁止声明实际 SQL、文件路径或其他插件的归属。database 必为 business；file 可保留业务数据，其他运行资源清理。
- 校验完整集合时拒绝重复 ID、缺失父级或依赖、版本不匹配、循环引用，并返回依赖优先顺序。

## 受信内置安装（知识精读同版本试点）

- 暂不以普通上传包、相同插件 ID 或用户提供的摘要授予执行权限。受信安装的预览和确认绑定同一目录状态与已审核的 marker、Worker 和 UI 摘要，任何一项不可用都拒绝新装，不回退到检出目录。
- 对既有启用安装，缺 UI 的探测只读。用户主动补齐时，在目录写锁和安装存储锁内重新校验激活状态、收据、已安装载荷、受信运行包和发行 UI，再原子发布。拒绝覆盖损坏资产；并发冲突后重新读取，不自动重放写入。
- 安装身份、授权、业务数据与待保存结果不参与 UI 修复写入。普通卸载保留历史；有活动任务或待保存结果时，先取消、恢复或保存，不能通过卸载绕过。
- 固定审核摘要不构成数字签名。跨版本迁移与回滚需另有验证，不能从同版本重装推断。

## 生命周期（目标契约，按插件逐项验收）
- install / enable / disable / upgrade / uninstall / purgeData 均有明确结果、错误与日志。
- 父级关闭时暂停子级，保留子级独立配置；依赖缺失时阻止激活。
- 卸载前展示受影响模块及资源；停止任务、进程、路由、监听，清理独占程序、缓存与凭据；检查共享引用。
- 业务数据库和专属持久化文件默认保留；删除须独立二次确认，按资源所有权及依赖检查执行。
- 支持失败恢复、可审计操作及兼容版本重新安装。
- 安装包须验证路径、大小、版本、来源、签名/信任策略及权限；解压不得越界或跟随危险链接。
- 示范插件端到端测试：安装→运行→停用→升级→保留数据卸载→重装→确认清除→残留检查。

现有工作台仍使用原型目录状态机。SDK 校验器尚未连接 Supervisor、数据库或执行器，不代表安装成功；后续新增插件须使用 SDK 契约。

## 独立包格式 v1（PR #4 已合并）

```sh
pnpm plugin:create demo.notes '我的笔记'
pnpm plugin:validate plugins/demo.notes/manifest.json
pnpm plugin:pack plugins/demo.notes demo.notes.lifeos-plugin
pnpm plugin:inspect demo.notes.lifeos-plugin
```

采用小型 JSON 包（format、manifest、files），每个文件包含 dist/ 相对路径、字节数、SHA-256、规范 Base64。只收录 manifest 和 dist 文件，避免默认收录源码、配置及依赖；dist 内仍须人工审查敏感内容。最多 256 个文件、每文件 2 MiB、总载荷 8 MiB、JSON 12 MiB。拒绝路径穿越、链接、大小写冲突及缺失入口。SHA-256 仅验证内容完整性，不能证明发布者身份。包适合初期小型静态插件，后续评估成熟归档/签名规范；不支持不可信并发修改的构建目录。静态 UI 的隔离及动态服务运行仍由后续 Supervisor 实现。

## Supervisor 文件生命周期（PR #5 已合并）

`pnpm plugin:install <package>`、`pnpm plugin:list`、`pnpm plugin:plan <id>`；从 plan 复制 token 后执行 `pnpm plugin:uninstall <id> <token> --keep-data`。删除业务文件须改为 `--purge-data --confirm-purge=<id>`，确认范围包括受影响的子插件。未明确选择即拒绝；界面未来默认保留。安装只支持无能力请求、无服务入口的静态 native 或 composite，以及 file/cache/config 资源；数据库和执行类资源拒绝。实际落盘、依赖阻断、计划防过期、物理清理和同版本兼容数据恢复由文件 Supervisor 管理。尚不启用/执行插件或自动升级。本轮新增本机 Web 管理接口（待 CI）。见 docs/SUPERVISOR.md。

文件 Supervisor 增加持久化事务日志：仅在完整暂存与预检后发布事务，提交前回滚、提交后清理。进程遗留锁需确认无活跃持有者后人工解除；断电一致性、运行隔离及数据库事务仍待实现。

## 静态启停与源码预览（开发分支）
插件安装后默认停用；父级与依赖须有效启用才可启用子模块；暂停保留子模块开关。native HTML 入口可通过 JSON 传输并以转义纯文本预览。当前不解析 HTML、不运行 JS 或服务、不提供插件页面渲染；动态插件需另行设计独立来源、权限及资源隔离。

静态启停可通过 `pnpm plugin:status` 获取 token，再使用 `pnpm plugin:enable <id> <token>` 或 `pnpm plugin:disable <id> <token>`；Web 与 CLI 共享状态语义。

## 静态页面渲染（开发分支）
静态 native 可通过独立本机来源渲染已声明 HTML 入口。当前只支持单 HTML、内联样式及 data 图片，禁止脚本、表单、外部子资源和任意路径访问；不提供相对资源或后端。独立来源目前所有插件共享 127.0.0.1:3001，iframe 采用 opaque origin sandbox；仅可信本机预览，不保证阻止所有框内导航。停用/卸载阻止新读取并关闭当前工作台中的预览。

## 动态运行契约（开发分支）
SDK v1 保持兼容。独立操作者审批记录拟绑定插件 ID、版本、OCI 镜像摘要和 offline-tool-v1 配置；声明不直接授予执行权限。当前 runtime-policy.ts 仅生成固定参数计划，拒绝额外 flags、UI、能力及持久化资源；动态安装仍被文件 Supervisor 拒绝。后续按 ADR 0003 实现并验证实际执行。

离线 OCI 实验 adapter 仅供操作者本机受控实验，审批与 Manifest 分离，禁止动态上传包直接启动。独立镜像运行镜像声明的命令，Manifest service 入口仅为契约声明，当前不用于指定容器命令。未建立安装/启停/升级/卸载及数据库事务联动；文件 Supervisor 仍拒绝动态安装。

实验 OCI 运行收据独立于安装收据，绑定批准镜像、版本、daemon 和运行 ID；记录 pending/cleaned/uncertain 及可确认退出码。恢复须操作者明确确认并匹配 daemon 与所有权；非正式插件授权或安装生命周期。

离线实验现在要求预先持久化匹配的独立操作者审批。批准精确规范化 Manifest、版本和镜像 digest；变更内容须撤销后重新批准。审批不授予 Kernel 能力或正式安装资格；当前仍为实验接口。

新的实验运行收据可记录准入审批 ID（schema 1 可选字段），历史记录兼容读取，不补造历史审批关联。批准版本/镜像/Manifest 匹配规则不变，当前批准状态不用于推断历史执行权限。

实验运行的 stop 与审批 revoke、recover 语义分离：stop 只向同 daemon 归属匹配的已运行容器发出停止，最终清理由原执行者完成；revoke 影响未来准入；recover 用于人工确认后的遗留容器清理。当前不支持预启动取消或正式插件启停联动。

首版 managed.* profile 只接受独立 tool，无 parent/dependencies/UI/Kernel capability/持久资源，批准 digest 后登记本机镜像。安装与启用分离，状态版本 token 防止陈旧修改，执行核对原批准 ID。新静态包禁止 managed.* 前缀，旧安装保持可读；当前为独立注册表，不宣称统一父子模块或 OCI 包物理卸载。

运行收据 schema 1 新增可选 cleanupEvidence，保留原状态、清理来源、容器 ID、观察时间；仅有归属匹配、实际移除和复查证据才允许恢复终结 pending/uncertain。旧记录兼容，缺失观测继续阻断 managed 生命周期，退出码未知留空。

统一目录复用 Manifest v1 精确依赖与父子拓扑验证。停用预览为后代及传递依赖结构影响；卸载范围为目标/后代逆拓扑顺序，范围外直接依赖为阻塞。managed 暂只接受独立工具；当前不开放跨注册表依赖写入或联合卸载。

受限静态刷新保持 Manifest v1 不变：已生效的无资源 native 插件，传入包仅包含声明的 HTML 入口；核对完整规范化 Manifest、activation token 和旧内容 SHA-256。仅替换入口内容，保留其它文件、收据与生命周期关系；禁止当作版本升级或资源迁移。
