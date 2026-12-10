# 窗口 D · 插件引擎交接

## D-02b：权威注册表写入预检
- D-02a head febf3c9 的 PR CI 48591778399 四个 job 全通过；本轮开始时 main aad37dc，PR #26 尚在途，继续同一独立分支（提交前再次核实）。
- 从 managed-tools 提取原有收据校验及读取至 managed-registry.ts；保持 schema 1、ID、审批与 digest 校验。静态写入口在共同锁内读取 managed peer（拒绝遗留锁、无效收据），随后取得静态锁并恢复事务后投影真实安装 ID/stateVersion；managed 写入口在共同锁及 managed 锁内读取静态权威 revision。
- 所有八个写入/运行入口检查完整图及独立注册表限制，安装/卸载额外调用 D-01 planCatalogWrite；静态仍校验原卸载 token、数据决定与二次确认，managed 仍校验原审批/未决收据。联合卸载范围必须与旧单表范围一致。尚不接受跨表边；旧重复 ID/无效 peer 需人工修复，禁止自动删数据。
- 静态生产构造器识别 LIFEOS_PLUGIN_HOME，读取对应 LIFEOS_MANAGED_HOME；自定义静态存储默认隔离，嵌入调用必须明确传 managedRoot。ManagedTools 注入实例仍需 coordinationRoot。共同锁域依赖同版本合作进程和统一配置。
- 新增 3 个核心测试，验证真实收据、旧 token、损坏/遗留 peer 锁、旧重复 ID 阻断及跨表边限制。CI 待核实；无公共 SDK/API/CLI 签名、依赖、迁移或其他窗口业务变更；内部构造器新增可选参数。
- 下一步：验证跨进程故障、恢复与锁作用域，设计有效状态、停止调度与事务协议后再支持混合父子依赖。

## D-02a：注册表外层协调锁
- 基线 main 748cffe（集成窗口已合并 PR #22）；D-01 head 04cce65 的 push CI 48590771998 四个 job 均成功。D-02a 独立分支 feat/kernel-catalog-coordination，保留 D-01 已合并成果，未继续修改已关闭的 PR。
- 新增 catalog-write-lock.ts：以 LIFEOS_PLUGIN_HOME 解析的静态存储根为共同锁域，mkdir 原子获取 .catalog-write.lock，竞争立即失败，普通退出 rmdir；既有锁、异常文件及符号根安全拒绝。进程崩溃保留锁，不自动猜测持有者。
- FilesystemSupervisor install、setEnabled、refreshStaticPage、uninstall 与 localManagedTools install、setEnabled、run、uninstall 共用外层门；现有 CLI/Web 复用方法，不改请求或 token。ManagedTools 直接注入测试/嵌入实例须显式指定 coordinationRoot 才加入跨注册表锁域；本机生产 factory 固定配置。
- 锁序：catalog → managed → static（安装时碰撞检查，读锁结束后再进入 approval）/approval → receipts；静态写入为 catalog → static。读查询保留原锁，静态读可能触发既有事务恢复；独立审批、实验 stop/recover 仍用既有锁，不接入 catalog，避免阻断活动运行停止与恢复。managed run 保守持有外层锁到实际执行返回。
- 新增 4 项 node:test；扩展真实 managed 进程崩溃 fixture，验证遗留协调锁阻止生命周期操作、确认原进程退出并实际恢复容器后才移除锁。当前未实现自动遗留锁恢复或跨注册表 saga。
- 本地 git ls-remote 因 DNS 失败；完整 CI 依赖 GitHub Actions，D-02a 新 head 结果提交后核查。无依赖、迁移、SDK/API 签名改动，不触碰全局文档、业务插件或其他窗口 PR。核查 #21/#23 文件列表，当前无路径交集。

## D-01 已完成内容
- 内部 catalog-write-plan.ts 复用 SDK 完整图验证，模拟 install、replace、uninstall；校验重复 ID、精确版本、循环、后代逆序和外部依赖阻塞。绑定声明、来源、期望开关、revision 与请求。
- 新增 6 项核心测试；仅内部图预检，仍未连接权威执行。managed 独立离线工具限制保持原样，预检 token 不构成授权。

## 协调声明
- 新的合作锁协议要求同一套 LIFEOS_PLUGIN_HOME 且所有实际写入进程使用相同版本。升级时必须停止旧 Shell/CLI/运行任务，再启用新版本；旧二进制、直接篡改存储或配置不同根目录可绕过协调。锁仅用于可信本机同一文件系统，不提供分布式锁、断电保证或授权。
- 其他窗口沿用 Manifest v1、静态包与刷新接口；竞争时可能收到既有 store locked 类错误，刷新后由操作者重试。新锁遗留时须确认所有写入者已停止，依次核实注册表/运行收据及恢复，再人工解除；严禁直接批量删锁。
- 集成窗口负责合并及全局文档。

## 下一轮
1. 核实 D-02a 新 PR 最新 head 的 core、application、oci-experiment、独立 live probe；通过后交集成窗口。
2. 权威 revision 与图预检已接入；继续验证静态恢复路径、跨进程竞争、锁作用域。
3. 混合父子启停、调度准入、活动运行确认、可恢复事务。逐步开放动态依赖声明，禁止提前扩大 managed profile。
4. 资源归属、数据库隔离、升级/回滚、权限与任务调度。
