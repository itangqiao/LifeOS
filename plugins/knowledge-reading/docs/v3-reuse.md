# 知识精读 V3 · 开源复用审查与接续计划

## 基线与冻结

2026-12-13，用户批准暂停新增知识精读业务自研，优先验证成熟产品与薄适配。main 53778e4bdedbb4e2acb153a5b23b98df0e529a30；#173 ee1f70fe4f1a2eea2480f92af72a9642582eb48d 保持 Draft，既有 Foundation 49130533336 核心 564/564、专项 6/6、真实 Chromium 与 Business/Push 通过证据不变；#172 9e56252bc30e6543ab1634b0c585632d5efe49d8 继续独立负责通用框架。协调评论 [#173](https://github.com/itangqiao/LifeOS/pull/173#issuecomment-7675859651) 与 [#172](https://github.com/itangqiao/LifeOS/pull/172#issuecomment-7675860236)。仅记录协调，无法控制其他会话或确认 Astra 已停止。禁止重复实现 P0b.4–P2、修改既有业务、迁移/删除历史、擅自合并。共享 HANDOFF 由 #172 维护，本独立专题即当前 V3 交接，避免同文件竞争。

范围：B 站/本地授权视频 → 已有字幕优先 → 本机转写 → 精确带时间戳逐字稿、来源/分 P 去重、搜索阅读管理；无 GPT 加工、默认无外发和费用。保留 Mac Studio M1 Max / MacBook Air M5、未来 Linux/1Panel、独立插件生命周期及历史只读。已读仓库元数据、代表性实现、依赖清单、API 和测试源码；未运行上游测试、安装、下载模型或调用服务。未作完整依赖漏洞、传递许可证或模型许可证审计。源码未覆盖的行为为未知。候选成本为定性估计。

## 八项候选：固定上游与实际证据

| 候选（固定 commit） | 许可证（仓库声明）/运行依赖 | 核心代码、接口和数据 | 缓存/恢复与测试证据 | 初判及接入成本 |
|---|---|---|---|---|
| [VideoToNo](https://github.com/like-attract/video-to-note/tree/4fa35b87fc003b3a6f55a12976b24fc1cfdb2de6) | MIT；[requirements](https://github.com/like-attract/video-to-note/blob/4fa35b87fc003b3a6f55a12976b24fc1cfdb2de6/backend/requirements.txt) FastAPI、yt-dlp、faster-whisper、sherpa-onnx、PyAV、MCP | [video_processor.py](https://github.com/like-attract/video-to-note/blob/4fa35b87fc003b3a6f55a12976b24fc1cfdb2de6/backend/video_processor.py) 字幕、分P与合并；[main.py](https://github.com/like-attract/video-to-note/blob/4fa35b87fc003b3a6f55a12976b24fc1cfdb2de6/backend/main.py) transcript-only 模式、task runtime 和 transcript.json | resume_task_id、已完成 transcript 复用、取消；[test_cancellation.py](https://github.com/like-attract/video-to-note/blob/4fa35b87fc003b3a6f55a12976b24fc1cfdb2de6/tests/test_cancellation.py) 各阶段挂起桩与取消时限；逐片续跑、杀死全部子进程、真实断电/数据保留未证 | P0 完整产品私有服务试点；中成本 Python 隔离环境、映射任务与段、禁止 GPT、非正式接口和登录态默认关闭 |
| [bili2text](https://github.com/lanbinleo/bili2text/tree/2a833265dbaf5d4ba1aad9009caba75f7472137a) | MIT；Python 3.10–3.12、uv、yt-dlp；Whisper/SenseVoice/FastAPI/MiMo 可选 extras | [API](https://github.com/lanbinleo/bili2text/blob/2a833265dbaf5d4ba1aad9009caba75f7472137a/docs/API.md) 任务、进度、SQLite 索引、分类标签、正文版本；[pipeline](https://github.com/lanbinleo/bili2text/blob/2a833265dbaf5d4ba1aad9009caba75f7472137a/src/b2t/pipeline.py) 输出 TXT 与 metadata，未完整保存 segments | [mimo.py](https://github.com/lanbinleo/bili2text/blob/2a833265dbaf5d4ba1aad9009caba75f7472137a/src/b2t/transcribers/mimo.py) 60s 切片、并发、哈希缓存与替换；[test_mimo](https://github.com/lanbinleo/bili2text/blob/2a833265dbaf5d4ba1aad9009caba75f7472137a/tests/test_mimo.py) 桩证明命中跳过请求、模型语言隔离；本机 Whisper 整段，MiMo 时间为分片起点加固定时长 | P0 资料库/API 适配候选，中成本；时间戳/分P键/归档版本及取消保护须补验；不直接替换现有档案，不启用云端 |
| [Vibe](https://github.com/thewh1teagle/vibe/tree/0a957b082d862e9e3b53285423bdc7fdf95d9df6) | MIT；独立 [vibe-server Cargo](https://github.com/thewh1teagle/vibe/blob/0a957b082d862e9e3b53285423bdc7fdf95d9df6/server/crates/vibe-server/Cargo.toml) Rust/Axum/GGML 0.6.3，Whisper/Parakeet/Nemotron/Zipformer | [transcriptions.rs](https://github.com/thewh1teagle/vibe/blob/0a957b082d862e9e3b53285423bdc7fdf95d9df6/server/crates/vibe-server/src/server/routes/transcriptions.rs) /v1/audio/transcriptions，multipart、JSON/SRT/VTT、流式 NDJSON、词级与稳定时间轴；本地任意路径默认关闭，需保持关闭 | 模型等待限时；[queue test](https://github.com/thewh1teagle/vibe/blob/0a957b082d862e9e3b53285423bdc7fdf95d9df6/desktop/src/pages/main/hooks/use-transcribe-queue.test.ts) Tauri 桩；服务端逐片持久恢复和实际取消资源退出未证 | P0 本机后端，若有匹配可验证原生制品成本低至中；若需自行编译/多模型依赖则中至高。保持现有 whisper.cpp 基线 |
| [BiliNote](https://github.com/JefferyHcool/BiliNote/tree/90940fde4d224d0f69ad99674f4af0a1ea52d3c4) | MIT；[requirements](https://github.com/JefferyHcool/BiliNote/blob/90940fde4d224d0f69ad99674f4af0a1ea52d3c4/backend/requirements.txt) FastAPI、faster-whisper、ChromaDB、Celery 等较广依赖 | [note.py](https://github.com/JefferyHcool/BiliNote/blob/90940fde4d224d0f69ad99674f4af0a1ea52d3c4/backend/app/services/note.py) 字幕优先与 JSON segments 缓存、音频/Markdown 缓存；[Groq](https://github.com/JefferyHcool/BiliNote/blob/90940fde4d224d0f69ad99674f4af0a1ea52d3c4/backend/app/transcriber/groq.py) 压缩音频及返回段 | [串行测试](https://github.com/JefferyHcool/BiliNote/blob/90940fde4d224d0f69ad99674f4af0a1ea52d3c4/backend/tests/test_task_serial_executor.py) 峰值执行数1；整任务缓存直接写文本，授权/分片账本/崩溃原子恢复未证 | P1 局部复用，整体集成成本高，GPT/向量/导出等超需求；不自动接入 Groq、不扩大媒体访问 |
| [Scriberr](https://github.com/rishikanthc/Scriberr/tree/a353078fd96b8aca4002681813524b7397c90df1) | MIT；[go.mod](https://github.com/rishikanthc/Scriberr/blob/a353078fd96b8aca4002681813524b7397c90df1/go.mod) Go1.24/Gin/GORM/SQLite，另有 Python 引擎 | [Swagger](https://github.com/rishikanthc/Scriberr/blob/a353078fd96b8aca4002681813524b7397c90df1/docs/api/swagger.json) submit/upload/status/transcript/kill 等；[queue.go](https://github.com/rishikanthc/Scriberr/blob/a353078fd96b8aca4002681813524b7397c90df1/internal/queue/queue.go) 任务/进程跟踪、自动 worker 数、恢复 pending/zombie | [queue_test](https://github.com/rishikanthc/Scriberr/blob/a353078fd96b8aca4002681813524b7397c90df1/internal/queue/queue_test.go) worker 数/环境变量；实际子进程恢复、分片缓存一致性和数据迁移未证 | P1 队列与取消参考；整套服务需 Go/Python/数据库并存，中高成本，避免第二个权威队列 |
| [VideoLingo](https://github.com/Huanshere/VideoLingo/tree/d2d5a046d97526ae4950294cc5663ad520b22f52) | Apache-2.0；[requirements](https://github.com/Huanshere/VideoLingo/blob/d2d5a046d97526ae4950294cc5663ad520b22f52/requirements.txt) Qwen/MLX/PyTorch/Streamlit/对齐、字幕翻译与 TTS | [transcription_cache.py](https://github.com/Huanshere/VideoLingo/blob/d2d5a046d97526ae4950294cc5663ad520b22f52/core/asr_backend/transcription_cache.py) schema4、媒体指纹、包版本/模型配置、逐 part JSON、词/段校验、临时文件 replace | [test_transcription_cache](https://github.com/Huanshere/VideoLingo/blob/d2d5a046d97526ae4950294cc5663ad520b22f52/tests/test_transcription_cache.py) 内容与配置身份、路径/密钥排除；使用媒体 MD5 加配置 SHA256、损坏缓存返回 miss、可覆盖、不证明业务结果所有权 | P1 局部复用设计与测试，整套成本高；现有 #173 具备更适合本机所有权的不可变缓存，不重写 |
| [Speaches](https://github.com/speaches-ai/speaches/tree/993994f7984bf3fe9655b267448328cf66fccb42) | MIT；[pyproject](https://github.com/speaches-ai/speaches/blob/993994f7984bf3fe9655b267448328cf66fccb42/pyproject.toml) Python3.12、CTranslate2、faster-whisper、ONNX、TTS、WebRTC、Gradio、Pyannote | OpenAI 兼容 ASR/流式服务、模型装卸；无已核实 B 站业务档案契约 | [timestamp tests](https://github.com/speaches-ai/speaches/blob/993994f7984bf3fe9655b267448328cf66fccb42/tests/api_timestamp_granularities_test.py) JSON 与 verbose_json、segment/word；业务缓存/持久恢复未证 | P2 标准 ASR API 备选，中高环境成本；Mac Metal 与 ARM 容器加速须实测 |
| [Buzz](https://github.com/chidiwilliams/buzz/tree/2454529796a6db39f08967ddc2fd709bb9bbdf29) | MIT；[pyproject](https://github.com/chidiwilliams/buzz/blob/2454529796a6db39f08967ddc2fd709bb9bbdf29/pyproject.toml) Python3.13、PyQt6、torch、faster-whisper、whisper.cpp 等 | 桌面多引擎/队列；[local_whisper_cpp_server_transcriber.py](https://github.com/chidiwilliams/buzz/blob/2454529796a6db39f08967ddc2fd709bb9bbdf29/buzz/transcriber/local_whisper_cpp_server_transcriber.py) 明示当前未使用、Windows 专用，不能视为现成 Mac 服务 | [whisper_cpp_test](https://github.com/chidiwilliams/buzz/blob/2454529796a6db39f08967ddc2fd709bb9bbdf29/tests/transcriber/whisper_cpp_test.py) 真实转写与语言断言源码及桩；持久分片恢复/API 未证 | P2 本地引擎行为/基准参考，整套桌面依赖重，暂不导入 |

## 扩展搜索

本轮搜索词：GitHub self hosted video to transcript Bilibili subtitle first open source whisper timestamp local video notes transcript；self hosted audio transcription knowledge base transcript search local API；Bilibili video transcript subtitle download whisper B站逐字稿。另沿相关项目/替代入口查询。2026-12-13 仓库快照与公开 README 仅作候选线索：

- [KIRVO-REPORTING/video-to-notes](https://github.com/KIRVO-REPORTING/video-to-notes) MIT，118 stars；CLI/SKILL，字幕优先/Whisper fallback/报告；优先验证能否关闭总结、结构化时间轴输出、许可与命令边界。
- [open-transcript](https://github.com/cassieliang6709/open-transcript) MIT，1 star；本地字幕工作台、搜索播放联动；参考，不优先整套接入。
- [shared-video-transcriber](https://github.com/ZY-ZhichaoYu/shared-video-transcriber) MIT，9 stars；多平台/本地 CLI、MCP。
- [harvest](https://github.com/2phite/harvest) MIT，2 stars；字幕质量门禁、时间轴与资料包；考察分P匹配、覆盖与漏尾策略。
- [video2text-studio](https://github.com/0ltremar3/video2text-studio) Apache-2.0，0 stars；派生版转写服务；核对原始上游及依赖，不默认采用。
- [vts](https://github.com/gorynychzmey/vts) AGPL-3.0，6 stars；知识库与语义搜索，超出首期；许可与常驻服务成本高。
- [trace1729/video2text](https://github.com/trace1729/video2text) 仓库许可未知，1 star；字幕/ASR 及 LLM 流水线；仅作线索，未确认许可前禁止复制。
- 另发现 [farmerWHL/video-transcript](https://github.com/farmerWHL/video-transcript)、[bilibili-media-hub](https://github.com/9Kun/bilibili-media-hub)、[bilibili-video-subtitle-extractor](https://github.com/tinker1000a-design/bilibili-video-subtitle-extractor)、[meetingkb](https://github.com/ryletko/meetingkb)。仅公开搜索结果，尚未源码/许可证审计。
- LuShan123888/Bilibili-Captions 当前查询未返回完整仓库元数据，状态未知，暂不入选。此清单非全网穷举，不能用数量替代能力/许可审查。

## 与现有实现对照及淘汰条件

| LifeOS 范围 | 处理 |
|---|---|
| source.ts / subtitles.ts / 原资料库 | 已有源键、字幕校验及历史格式，保留至真实替代通过；优先适配候选结构化段，不能只导入 TXT |
| transcriber.ts / Worker | whisper.cpp 保持基线；Vibe 仅通过受信私有 API 或固定 CLI 比较，禁任意本地路径/自动远程模型安装 |
| #173 plan/cache | 冻结，保留不可变账本与实际 PCM、模型哈希契约；若候选真实逐片恢复、同身份与数据保留达到同等质量，才考虑替代 |
| transcription.ts / pending-save / Supervisor | 任务权威所有权、取消、未知退出保护、原子保存、历史保留继续使用；上游状态只映射，不重复任务中心 |
| 计划中的资料库独立存储、搜索、标签、版本 | bili2text 优先比较，评估同一权威档案、原来源/分P、时间段、失败恢复和迁移；不得盲目导入第二套 SQLite |
| 计划中的字幕优先及多引擎 | VideoToNo 首测本地授权链路；BiliNote 局部参考；对远端媒体、字幕、外发分别确认正式权限 |
| 云端 | Groq/MiMo/其他服务不调用，免费资格、模型时间轴与费用硬限制未知 |
| 插件生命周期 | Dot 统一；独立环境、固定制品、私有目录、取消回收、卸载保留历史、升级回滚；禁止改公共接口以迁就单一候选 |

## 下一轮：最小真实复用试验，而非开发

顺序：1) VideoToNo transcript-only 本地文件；2) Vibe-server 同一输入、同一模型条件下与 whisper.cpp 基线对照；3) bili2text 资料库与 API 的导入/导出/版本恢复隔离试验。每次只安装一个候选的最小必要依赖，固定精确制品；先核许可证、传递依赖、模型来源、安全公告、安装脚本、网络默认行为及 Mac arm64 支持。不开云端，不提交未公开媒体，不导入个人资料库。环境不能访问用户 Mac 时，记录阻塞和可复现命令，不假装验收。

使用已授权约20分钟中文样本（至少50时间锚点、有首尾词和跨片句），另备合成短片、静音/损坏输入。记录阶段调用次数、时间戳越界/漏尾、CER、RTF、RSS、磁盘、冷启动、缓存复用、取消实际进程退出、重启恢复、重复来源/分P、写入失败、旧记录哈希；验证完整卸载、重装与回退，不删用户数据。若缺模型或工具，先核实制品并取得必要授权，不自动安装/外发。合格后给出最薄接口适配差异与迁移计划，另立业务 PR，未授权不合并。全部候选尚未完成真实对照，V3 选型未最终确定。
