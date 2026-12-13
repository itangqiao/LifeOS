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


## 2026-12-13 · 免费采集引擎 P0 技术与合规审计

### 已验证
- 分支集成：main `d421f8bf` 已合入 `feat/knowledge-reading-p0`，提交 `82b70b5f`；compare main...feature 为 ahead 7 / behind 0。无冲突，原插件文件和测试保留。
- Foundation CI `49051025310`：scope/core/OCI/application 全部 success；application 中 typecheck、build、本地应用 smoke、Chromium 截图步骤成功。intelligence-live-probe 与 delivery-live-probe 跳过。该证据不代表真实 Mac、B 站授权或 Whisper 性能验收。
- B 站开放平台公开文档列出账号授权、用户管理、视频管理、授权数据开放等类别，未发现公开字幕/逐字稿读取 API。现行服务条款对未经授权的自动化内容提取、下载和抓取设有限制。社区文档中的播放器/字幕接口属于未在公开开放平台文档中确认的接口，不能当作官方授权依据。
- `whisper.cpp` 官方仓库许可证为 MIT，最新稳定发布为 v1.9.6；官方 CLI 支持 macOS Apple Silicon（Metal/Core ML）、Linux/Docker，音频输入包括 FLAC/MP3/OGG/WAV，输出支持 SRT/VTT/JSON 与进度输出。Homebrew 当前稳定公式为 1.9.6，提供 Apple Silicon 与 Linux ARM64/x86_64 包。模型需单独获取，不随公式安装。
- yt-dlp 仓库为 Unlicense，但其 B 站下载用途仍受平台条款约束；不把开源许可等同于内容获取授权。FFmpeg 仅考虑处理用户本地提供的媒体文件，不打包、不用来抓取 B 站远端流。

### P0 实施边界
1. 字幕：支持用户提供且有权使用的 SRT、WebVTT、B站 BCC JSON 文件；解析成统一 segments（startMs/endMs/text），保留原始文本与来源元数据。直接远程抓取字幕接口暂不进入产品。
2. 语音：用户选择本地音频/视频文件后，使用固定版本 whisper.cpp 本地识别；模型路径由操作者配置，默认不联网下载、不上传第三方、不调用 GPT。视频音轨提取仅处理本地文件。
3. 安全：不接受插件包自带任意命令；宿主固定调用受信 whisper-cli/可选 ffmpeg，shell=false、固定参数、路径/文件类型/大小/时长限制、私有临时目录、任务取消/超时、失败清理与重启恢复状态。先完成安全审查再做一键 UI。
4. 数据：现有得到大脑记录与原文/笔记分栏保持兼容；本地字幕与 Whisper 记录允许没有 AI summary，避免伪造笔记。按 BV+分P 去重，保留时间戳、转写来源、模型版本与创建时间。
5. 验收：纯解析单测；恶意字幕/损坏媒体/超限文件/路径穿越/重复/来源不匹配负例；固定进程参数与取消测试；1440×900 浅色桌面 Chromium；Mac 实际合法媒体转写准确率、耗时、内存和温度测试。Docker 仅在 Mac P0 通过后适配。

### 尚未完成
- 尚未修改字幕解析、档案模型、UI 或本机转写执行器。
- 尚未获得官方 B 站字幕读取授权；不实现未公开 API 抓取。
- 当前执行环境无法访问用户 Mac，whisper-cli 未安装；无实际中文 ASR 样本测试。
- 下一步先做 P0.1 字幕文件导入与向后兼容档案，再实施 P0.2 固定宿主转写器。禁止自动下载 B 站内容、读取/导出登录 Cookie、绕过风控、自动重试未知提交或调用 GPT 加工。

## 2026-12-13 · P0.1 字幕导入实施进度

- 实现文件 plugins/knowledge-reading/subtitles.ts：SRT/WebVTT cue 解析，B站 BCC JSON body 解析，统一毫秒时间戳与字幕段校验；限制 8 MiB 文件、50,000 段、24 小时跨度和 1.8M 正文字符。纯解析测试覆盖格式、实体/标签清理、时间戳、损坏输入与容量限制。
- archive.ts 增加 sourceKind=subtitle-file 记录，保留 segments、原文件名和格式化原文；沿用现有私有目录、文件权限、原子替换、安装锁和 BV+分P 去重。旧 Biji 档案读取时映射为 sourceKind=biji，保留原文与 summary。
- 知识精读界面加入字幕文件导入 Tab、文件预览、确认保存、资料列表来源标记与持久化阅读；现有得到大脑桥接/人工确认流程保留。浏览器 smoke 加入字幕选择、导入、刷新后读取。
- 首轮 CI 49052469064 真实失败定位：tests/browser/knowledge-reading.mjs 原有错误来源回归断言等待 /请核对来源/；API 的统一 InvalidImport 文案漏掉该短语。修复 API 提示，并在 file.text() 前增加 8 MiB 文件大小保护及超限测试。新提交待 CI。
- 验收状态：解析与档案测试由 CI core 执行；浏览器新增流程须由下一轮 application Chromium 实际跑通。暂未创建 PR、未合并；P0.2 whisper.cpp 受限宿主执行器与 Mac 实机合法样本验收仍待完成。
### P0.1 第二轮 Chromium 定位修复

- Foundation CI 49052956699 core/scope/OCI 成功；application 实际执行字幕文件选择、解析、确认保存，随后因标题文本同时存在于左侧列表与右侧详情而触发 Playwright strict-mode 歧义。将两处断言改为精确 heading role，下一轮确认保存后展示及 reload 持久化。
### P0.1 第三轮 Chromium 定位修复

- CI 49053294910 的真实日志证明字幕导入保存已完成；正文查询因 `.text` CSS Modules 哈希类名不匹配而超时。增加 `data-testid=reading-transcript` 并统一更新两处查询，继续做真实浏览器与 reload 持久化验收。
### P0.1 第四轮 Chromium 断言修复

- CI 49053538955 的实际浏览器日志：字幕文件选择/解析/保存、详情标题及 transcript testid 定位成功；失败仅为 Node assert.match 收到字符串而非 RegExp。两处正文断言改为 `assert.ok(text.includes(...))`，继续验收 reload 后数据持久化。
## 2026-12-13 · P0.2 Whisper 本地执行器

- 官方 CLI 当前文档确认 --print-progress 通过 stderr 输出 progress = NN%，支持 SRT 输出；README 明确 CLI 输入需要 16-bit WAV，并给出 FFmpeg 转换方案。LifeOS 固定 FFmpeg 将用户本机媒体转换为 16 kHz、单声道、16-bit PCM WAV，再由 whisper-cli 输出 SRT；进度来自真实 CLI 回调，不估算百分比。
- 执行器固定二进制路径来自本机环境变量，校验 realpath、常规文件、owner、权限、硬链接及模型体积；spawn shell=false，参数由宿主生成，FFmpeg 只允许 file 协议并限制首条音轨与最长 3 小时，进程输出有界、支持进度解析、超时和 AbortSignal 取消。模型不自动下载，媒体不上传云端。
- 首次 CI 49054247667 发现 whisper metadata 版本正则转义错误、ProcessEnv 类型需要 NODE_ENV，以及漏导入 path.join；均已精确修复。后续还需 API 上传流、持久任务收据、取消/中断恢复、档案保存和 UI 接入。
## P0.2 本机转写任务闭环（2026-12-13）

### 已实现
- `src/supervisor/knowledge-reading-transcriber.ts`：固定宿主调用 FFmpeg/whisper-cli；校验二进制与模型路径、owner、权限、硬链接和体积；FFmpeg 仅允许 file 协议，抽取第一条音轨，转换为 16 kHz mono PCM16 WAV；whisper-cli `-l auto -t 4 -osrt -of ... -pp`。进程使用 shell=false、最小环境、有限输出、进度解析、超时与 AbortSignal 取消。
- `src/supervisor/knowledge-reading-transcription.ts`：流式媒体上传（512 MiB 上限）、单任务锁、私有工作目录、原子任务收据、进度更新、取消、失败清理、重启后 unconfirmed 状态与显式恢复。恢复会校验锁/目录权限，用户确认进程停止后才清理残留文件。
- API：POST/GET `/api/knowledge-reading/transcribe`；GET/DELETE/POST recover `/api/knowledge-reading/transcribe/[id]`。所有写操作与状态读取限制同源 loopback，并通过插件安装锁检查生命周期。
- UI：新增「本机转写」Tab，支持用户选择本地媒体、上传状态、真实进度、取消、失败详情及中断恢复；完成后自动存入资料库。任务与档案持久化，页面刷新后可读取最近任务。
- 档案新增 `sourceKind=whisper`，保存 `whisper.cpp` 版本、模型名、原始媒体文件名与带时间戳段落。完成状态与档案提交间提供崩溃后对账。
- CI 49056913849 全部必要门禁通过；Chromium 实测字幕闭环、本机媒体上传与缺少工具配置的失败收据、刷新后状态持久化。真实 Whisper 成功转写尚未在 CI 执行。

### 本机运行配置
- 安装本机 FFmpeg 与 whisper.cpp；模型由用户从官方来源自行下载，LifeOS 不自动下载。`.env.local` 设置 `LIFEOS_FFMPEG_BIN`、`LIFEOS_WHISPER_CLI`、`LIFEOS_WHISPER_MODEL` 三个绝对路径。
- 支持 MP4/MOV/M4V/MKV/WebM/AVI 与 MP3/M4A/WAV/FLAC/OGG/OPUS/AAC。最大 512 MiB，最多处理前三小时。用户自行选择有权使用的本地文件；LifeOS 不下载 B 站视频、不抓取未公开字幕接口、不上传第三方、不调用 GPT。
- 进程重启后任务标为等待确认。用户需先在 macOS 活动监视器确认 ffmpeg 和 whisper-cli 已退出，再点击恢复清理残留文件。任务完成后自动清理音视频临时文件，保留字幕档案和任务收据。

### Mac L3 待验收
- 真实本机 ffmpeg/whisper-cli/model 配置检查；至少一份用户有权使用的真实中文媒体端到端转写。
- 复核 SRT 时间戳、分段、中文准确率；记录音轨提取耗时、转写耗时、峰值内存、CPU/GPU、温度与模型。
- 实测主动取消、超时、损坏媒体、无音轨、缺模型、插件停用/卸载、服务重启、未完成任务恢复和残留清理。
- 当前执行环境没有用户 Mac 终端访问权限。Mac L3 通过前保持独立分支，不创建 PR、不合并 main。
## 2026-12-13 · 初始化锁竞争补充修复

- `reading.tsx` 的资料库 GET 与最近任务 GET 共用插件安装目录 fail-fast lock；首次加载期间其它插件管理请求可能短暂占锁，返回 409。增加仅针对 GET 的 5 次有界退避重试（60/120/180/240 ms），POST 写入不重试；即使资料库读取失败，task hydration 的 finally 仍会完成，避免 taskLoaded 永久卡住。
- Homebrew 公式当前名称为 `whisper.cpp`，安装命令为 `brew install ffmpeg whisper.cpp`；执行文件仍为 `whisper-cli`。

## 2026-12-13 · Whisper 模型名持久化回归修复

- 基线 #170 head `7b263793`：四条 CI 49062393654/49062393676/49062393734/49062393634 全部成功，复用既有证据。实际复现 archive.ts 双重转义正则拒绝 ggml-medium.bin、ggml-large-v3-turbo.bin、ggml-small-q5_1.bin。用户授权原分支最小修复；#171 迁移窗口保留独立叠加，禁止双写。
- 修复仅限模型 basename 元数据校验：允许合法量化名称，拒绝斜杠、反斜杠、控制字符、DEL、独立点/双点；保留原长度及空白校验。新增保存、重新打开档案、时间戳原文及拒绝非法输入后档案不变的回归测试。独立正则检查 5 个合法名及 8 个非法名通过；完整测试与本次 head CI 尚待执行。
- Mac L3 仍需要真实 Mac 终端与合法中文样本：CER、RTF、峰值内存、CPU/GPU、时间戳、取消与恢复。继续保持 #170 Draft，不合并、不新增业务；#171 负责人对齐本修复后使用受影响必要门禁。

## 2026-12-13 · 链接驱动采集与状态灯 P0 切片

- 用户批准 #170 原分支实施，#171 保持独立叠加，协调评论 7671571328。基线 384219b 四 workflow 全部 success，545/545 已验；本切片为新变更，必要 CI 尚待执行。
- 删除得到大脑专用扩展、桥接、人工导入入口；archive 拒绝新 Biji 记录，保留旧档案及读取校验、原文、摘要、来源、去重、卸载保护。测试用隔离旧格式磁盘 fixture 验证重启和读取，不再通过已退役接口写入。
- 链接校验与去重先行；本机字幕解析、Whisper 任务真实状态驱动灯色、可展开原因、进度及由既有 createdAt/updatedAt 推导的最近收据耗时。禁止模拟远端探测/转写进度。字幕导入与本地媒体仍由用户明确提供，云端未接通，不宣称全自动。
- https://open.bilibili.com/doc/ 未确认公开通用字幕读取权限；远端阶段黄灯。Groq 官方 https://console.groq.com/docs/speech-to-text 与 /docs/rate-limits 确认正式 ASR API、免费单文件25MB、每小时7200/每日28800音频秒（账户为准），仍需核实账户免费层、媒体来源及外发授权；不得引入低额度服务、Cookie/私有 API 或收费请求。
- 下一步仅核验新 CI 和 Chromium 实际截图、#171 集成；设计受控 Provider 调度与正式授权字幕检测，具备免费账户及外发授权后实现 Groq→Whisper；真实 Mac L3 待终端。保持 Draft，不合并。

## 2026-12-13 · V2 P0a 安全修复候选
- 基线 #170 `1adfc68`，main `d421f8b`；五条自动 CI 均成功（Foundation PR 49105909008、Push 49105903625、Business 49105909021、Docs 49105909005、Family 49105909062）。#171 `1a0e610` 仍基于 `c02f5dc`，存在冲突，迁移路径仍含退役入口。#170 单次业务修复，#171 负责搬迁对齐，不双写、不合并。
- 取消静默截断：FFmpeg 在固定私有输入/输出及原时限下按重采样样本时钟解码至 10801 秒（1 秒溢出哨兵），验证实际 RIFF chunk、文件长度、PCM 格式及 data 字节；超过 10800 秒立即失败，明确提示先分段，禁止调用 Whisper 或保存部分结果。严格解码错误退出。当前上限针对第一条实际解码音轨；分片账本、原媒体 PTS 映射、多音轨选择另期。无新依赖或档案 schema 变更。
- 资料库、最近任务、指定任务 GET 对确切外层 catalog lock 冲突映射 409；其他错误保留原状态，既有有界 GET 重试、POST 不重放、锁不抢占。补充真实隔离目录锁浏览器测试与稀疏 WAV 边界/损坏回归。恢复文案明确为清理后重新提交。
- Linux FFmpeg 独立合成 FLAC 命令实测哨兵产生大于 10800 秒 PCM；仅验证命令行为，完整新提交测试/真实 Chromium 与 Mac L3 待执行。没有云调用、下载、模型安装、历史数据迁移或合并。旧档案模块未改；保留历史测试断言。
- 下一步仅核验新 CI（实际变更触发），#171 迁移对齐退役入口、数据保护、锁修复和时长拒绝，联合树 L3；真实 Mac 仍待。Groq 等云端一律不接入。

## 2026-12-13 · 联合树 P0a 截图复核
- #171 由其他窗口集成至 #170，联合 head 64acc72，main 未合并。Foundation PR 49110044767 实测 547/547，真实 Chromium 保留 3h 边界、锁竞争、旧档只读及状态灯；原 49108274359 Business 与联合树四项必要 CI 成功。非阻塞 Delivery live probe 403 保留记录。artifact 16674592454 实际下载，复核三张知识精读截图。
- 实际截图发现填充按钮 hover 文字同底色（全局 .btn:hover 优先级），失败任务 phase complete 显示已完成。仅插件局部 CSS 与终态展示修复，新增真实浏览器颜色及失败语义断言、截图滚动到错误提示。未变更任务/数据/云端接口。新 head 必要 CI 待验证。
- 独立运行产物、物理卸载由原架构窗口负责；Mac L3 仍待本机权限。保持 Draft，不合并、不接云端、不重复 CI。

## 2026-12-13 · V2 P0b.1–P0b.2 候选
- 用户批准结果保护与收据容量治理，基线 #170 `3f460fe`（五条自动 CI 成功；Foundation 49110703747 547/547，真实 Chromium），main `d421f8b`。#171 已集成至本分支；开放 PR 仅 #170，恢复 Draft，禁止提前合并。现有代码目录为 plugins/knowledge-reading，独立运行产物另由架构专项处理。
- 保持 notes-v1.json、24 MiB、原有 BV/P 去重、旧档读取及原子替换。ASR 成功后在私有 work/<id>/pending-save.json 先落盘有界结果、身份与 SHA-256，再归档；失败时保留待保存收据及对应锁，已持久化后尝试清除原媒体/临时音轨。仅显式 retrySave POST 复用现有锁和档案函数，禁止重新启动引擎；同键不同内容保留冲突。重启对账须验证相同正文/元数据；仅已提交才清理。若结果落盘或锁失败，则保留原 SRT 等残留文件供人工检查，禁止盲目恢复删除。安装版本变更须人工检查，旧 checkpoint 不自动迁移。
- 最近任务收据 100 条仍有界；在锁释放、无活动/未保存记录的前提下，将最旧无残留工作目录的终态收据按原字节迁入私有 history/，按 ID 可读取，不自动删除。遇不确定状态或历史路径冲突 fail closed。历史收据持续增长，后续根据实际容量做归档管理。
- 新增测试候选：真实 24 MiB 边界（隔离合成旧档）、保存失败结果与旧档保护、同键冲突、重启对账、损坏 checkpoint、实际子进程替身计数证明仅重试保存、100 条收据迁档与残留目录保护、Chromium 保存按钮/请求断言。没有安装模型、调用云服务或访问真实用户数据；本轮本地 GitHub DNS 不通，完整新提交测试与真实 Chromium 待自动 CI，不能视为通过。
- 当前限制：待保存期间保留单任务锁，先解决归档空间/存储错误再保存；没有新增删除档案或自动扩大 24 MiB 的功能。新 checkpoint 成功后保留至归档完成，磁盘完全不可写时仅可保留已经存在的原始结果供人工处理。未实施分片账本、断点续传、Mac 实机或云端。

## 2026-12-13 · V2 P0b 首轮实际 CI
- #170 51c70d1 Foundation 49121739442：core job 151104391517 实际 549/550；新增 100 条收据迁档（427）、24 MiB 保存失败/重启/仅保存（428）、精确对账/冲突（429）全部通过。application job 151104448916 实际 typecheck/build/Chromium 成功，日志确认仅保存请求及旧档保护。真实 Mac 仍待验。
- 唯一 core 失败为原取消竞争用例第88行：测试主动获取外层锁时返回 store locked，尚未进入取消断言。仅对测试夹具获取锁做有限等待（最多500ms，精确锁冲突且回调尚未进入才重试），finally 确保取消并等待 job 后才清理隔离目录。原取消成功、进程停止、持锁90ms、工作目录移除、后续任务可启动断言保留；生产代码及锁不变。新 head 自动 CI 待验，禁止重跑旧树、云服务、合并。
