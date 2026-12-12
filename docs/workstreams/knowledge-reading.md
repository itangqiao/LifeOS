# 知识精读插件 P0 — 专项交接（2026-12-13）

状态：部分实施，阻塞于免费账号真实接入；尚未注册、安装或完成产品验收。基线 main 464f35318e8eb1639045cc40d0c656fe66966dfa。独立分支 feat/knowledge-reading-p0。

## 范围和复用
- 用户批准新增标准插件，桌面端，先获取 B 站链接原文及得到大脑 AI 笔记，禁止调用 GPT/Codex 加工。暂定插件 ID knowledge.reading，待实际 SDK 和宿主注册验证后固定。
- 已读 AGENTS、HANDOFF、PLUGIN_SPEC、SOURCE_LAYOUT、PRODUCT、PRODUCT_ACCEPTANCE、ARCHITECTURE、SUPERVISOR、WebDeck 专项、根 package.json、FilesystemSupervisor 及 kernel-pgboss-smoke.mjs。现有文件 Supervisor 支持原子安装、有效启停、业务文件保留及卸载确认；当前读取到的 supported() 明确拒绝通用数据库资源及执行能力，不能直接把数据库能力写进静态包。原生宿主与受控固定 API 参照 WebDeck；实际原生注册文件尚未成功定位，需完整 checkout。
- pg-boss 脚本明确是隔离候选，且绑定 AI 情报任务，不能直接复用其专用队列或声称已有通用生产 Worker。先审计实际固定任务授权和收据，复用适用的互斥、取消、状态和持久化；不另造通用任务引擎。
- P0 优先验证插件独占私有文件存储的可行性；如果采用 PostgreSQL，参照 WebDeck 专用 schema/角色及迁移预检，不使用共享业务库的高权限账户。持久化方案未最终选定。保留原文/摘要/来源链接/远端笔记 ID；默认保留业务数据卸载，凭据独立清理，二次确认删除。1Panel Docker 不依赖 Mac 路径，浏览器凭据与业务持久卷隔离，不开放远程 CDP。
- 开放 PR 查询仅 #168（轻量 CI）、#169（文档站）。此切片仅新增插件域、专项测试与独立文档，不修改共享宿主、根锁文件、CI、全局交接；集成窗口接手后按最新验收政策同步全局文档。PRODUCT_ACCEPTANCE 顶部规定 1440x900 浅色桌面及风险分级，AGENTS 仍有较旧深浅及 1280 规定，正式验收前需核对 #168 最终政策。

## 提取服务核查
- https://doc.biji.com/docs/AGhfwzioqiHbv4kbObjcuStnnBg 与 https://doc.biji.com/docs/HHuAwoyLpiboVHk75SfcdKc7n4d 明确 API 需要会员。https://github.com/iswalle/getnote-cli/blob/main/README.md 同样明确官方 CLI/Skill 会员条件。
- https://doc.biji.com/docs/JqogwyWIVioJRXk3Rv5cgILbnWc 文档支持 B 站公开链接；用户截图已有链接原文和笔记内容。当前免费账号实际授权和配额未实测。官方浏览器插件 https://www.biji.com/extension 为用户触发的官方保存候选。
- 正常浏览器 UI 自动化为候选，须核对服务条款及账户权益；仅专属登录会话、明确用户触发、单链接串行、正常网页提交与阅读，无验证码/风控绕过、私有接口逆向、批量刷量。禁止自动重试未知提交结果；先核对已有笔记。出现会员限制或挑战立即停止；条款不允许自动化则使用官方扩展/手动提交与导入。没有确认权限前禁止开启真实自动化。
- 当前未接触账号或凭据，未提交外部链接，未生成笔记，未调用 GPT。

## 本轮实现证据
- plugins/knowledge-reading/source.ts（blob 8f66729b13b2d7acfbfcd140ff121ae3a9b7f045）：直接 B 站 HTTPS 视频 URL 的有限解析、分 P 去重键、来源一致性、笔记 ID 和非空原文/摘要验证，保留两个内容字段原始字符；不联网。暂不支持 b23.tv 短链、非标准路径；单字段上限 200 万 UTF-16 代码单元。此校验不能证明远端内容完整或真实，必须另验实际页面。
- tests/knowledge-reading-source.test.ts（blob 6b994c6707034ecba87b34cc6317cc70042939b7）：Node 22.16.0 真实隔离 node:test 5/5、tsc 5.8.3 strict 单模块检查成功；远端两 blob 与本地测试文件完全一致。提交 ebea8069350a1f793a5732032ed3dbf5b98abd36、b16cfcbf9c6910adb19c0c6de84a736a0af1ba68。
- 全仓 Git clone/ls-remote 在当前环境 DNS 失败；浏览器连接要求 originating browser context；GitHub connector 部分文件 404（WebDeck manifest/README），源码搜索未返回结果。未获得完整工作树，未执行全仓构建、真实 PG、Chromium 或账号验证；未创建 PR、未合并、未修改用户数据。

## P0 下一步（必要）
1. Mac 本机或有认证浏览器的执行环境：确认最新 main、完整目录、在途 PR 及 #168 门禁；核实官方网页/扩展及条款，用户自行登录，不索取密码或 cookie。先用一条用户选择的公开 B 站视频验证提交、生成、原文、摘要、源链接/笔记 ID、重复提交恢复；记录脱敏结果，失败即暂停。
2. 依据真实 DOM 和规则完成有界适配器；接入标准 native 插件目录、固定同源权限、有效启停、用户显式确认、真实任务收据、专属持久化及保留卸载。界面只需资料列表、添加链接弹窗、状态、原文/笔记内容 Tab。确认 Mac 与容器的浏览器执行边界；无额外依赖未经审计。
3. 真实端到端：安装/启用→提交→获取→保存→重启重开→去重→停止/保留卸载/重装，二次确认清理用隔离 fixture；验证授权撤销、过期会话、未知提交、跨源拒绝及 1440 桌面。CI 仅用虚构 fixture，不上传私人笔记及凭据。通过才开独立 PR，不提前合并。
4. 共享 PRODUCT/ROADMAP/CHANGELOG/HANDOFF 与实现状态在最新主线协调后同步，防止覆盖其他窗口。

P1 批量队列与 Codex 教材加工、P2 复习能力暂停；P0 免费链路不可用时停止并报告，不扩大权限或购买会员。

## 续接核验（2026-12-13）

- 最新 main 586080810821cc98d6da403b9b62f68080ffb62f 已合并 #168；实际读取新 AGENTS，正式验收仅 1440×900 浅色桌面，认证、数据、生命周期为 L3。开放 PR 仅 #169 文档站；本分支核验前 head 1352022，未发生新增业务改动。未重跑原有单测。
- 重新查询已连接浏览器，实际错误：Browser access requires the originating browser context. 当前会话无法访问已登录页面或控制浏览器。官方链接说明 https://doc.biji.com/docs/GfPqwZfDRibB44kXvmvcQBRDngd 明确支持 B 站链接；官方 API 文档 https://doc.biji.com/docs/WOxgwObNNiyMHWk1dl0cJqSxnEd/ 列出 not_member 限制；网页自动化许可仍未确认。未验证真实免费账户、未提交链接、未读取笔记。
- 恢复条件：在本机工作区开启有真实浏览器控制权限的 Codex 会话，用户自行登录，确认条款后仅验证单个用户选定公开视频及原文/摘要；若只能手动操作则记录实际用户操作并明确自动化尚未验证。成功后才进行注册、UI、存储及 L3；保留现有分支，不开 PR、不合并、不调用 GPT 加工。

## 2026-12-13 · 实施更新（取代上方阻塞状态）

已接上当前登录网页，单次用户指定 B 站视频生成后列表新增一条。打开正式详情，原文 71 个带时间区间的段落，末段至 20:41，笔记独立可读。按 BV 搜索未匹配到旧同主题条目，不能将搜索为空作为可安全重试的证明。未核实账户套餐、剩余额度和来源按钮跳转，未读取凭据或上传真实正文。

已实现宿主原生注册包、安装指引、启停与版本检查、同源回环 API、私有原子档案、资料列表和双正文 Tab。可选扩展仅在用户点击时读取单篇，识别规则已经对真实网页检查。生成和粘贴仍由用户触发。无新依赖、定时任务、数据库迁移或服务器端浏览器。详见插件 README。

P0 运行 Foundation 测试与 1440×900 浅色 Chromium 虚构数据脚本，核验浏览器扩展实际加载与本机真实导入、来源、重启。验证前保留分支，不提交 PR。P1 队列及 P2 复习暂停。

## 2026-12-13 · P0 第二阶段候选

基线 734d746，Foundation #799 的 core/scope/application/OCI 成功，两项 live probe 跳过。main 5860808，开放 #169 无同域开发。复用真实单篇笔记证据，不重复登录或生成。官方开放平台文档 https://doc.biji.com/docs/AGhfwzioqiHbv4kbObjcuStnnBg 明示会员前提；未取得免费网页自动提交授权，保留手动生成。扩展 0.2.0 用户主动触发，申请可撤销的 127.0.0.1 HTTP 权限（浏览器权限涵盖端口，代码限定用户指定端口/固定页面），在打开的导入弹窗传递预览；不读取 cookie、不调用 API、不自动保存、无新依赖。来源地址仍需用户实际核对，重复采集拒绝覆盖，保存失败尝试刷新而保留草稿。补充 Chromium 桥接脚本候选，含错误源、覆盖、确认前零写入、关闭弹窗拒绝；新 CI、扩展实际加载及 Mac 联用尚未完成。当前环境 GitHub DNS 无法 checkout，使用 GitHub connector 提交原分支；无个人数据。下一步核验必要 CI，再用已有真实笔记联用、重启及隔离清理，完成后独立 PR，不合并。
