# 知识精读 0.1.0 候选

本机桌面使用。运行以下命令后在「插件管理 → 插件目录」检查并安装生成的文件，启用后从侧栏打开「知识精读」。

```sh
mkdir -p .lifeos/exports
pnpm plugin:pack plugins/knowledge-reading/host-package .lifeos/exports/reading-$(date +%Y%m%d-%H%M%S).lifeos-plugin
```

1. 添加链接，粘贴完整 B 站视频地址并点击「检查链接」。本机校验 URL、分 P 与重复资料；未获授权的远端字幕读取显示黄灯，未发出远端请求。
2. 有权使用的字幕选择 SRT/WebVTT/BCC JSON，解析并确认保存；或选择本地音视频，复用现有 FFmpeg/whisper.cpp 任务。
3. 状态灯以实际结果为准：绿色处理中/完成，红色失败，灰色等待/跳过，黄色需授权或配置。点击各行可展开原因及真实任务进度/耗时。Groq 为待授权候选，未调用 API。
4. 得到大脑专用浏览器助手和新导入已退役；历史笔记、原文、来源和笔记 ID 保留可读。已安装的旧助手请从浏览器扩展管理中自行移除。

宿主只接受同源回环请求。浏览器和登录会话在桌面，服务端无需浏览器。1Panel 容器请将插件存储持久化，只绑定本机回环并使用本机隧道，保持私有目录 0700、文件 0600。暂未验收外部域名、反向代理或容器部署。文本以明文存放在 LIFEOS_PLUGIN_HOME 下的专属 business 目录，请加密备份。字幕文件上限 8 MiB（读取前检查文件大小），单字段上限 200 万 UTF-16 单元、请求 12 MiB、档案 24 MiB。默认保留卸载，清理必须二次输入插件 ID。此操作仅影响本地专属目录，远端笔记保留。


## 本地字幕文件导入

知识精读支持导入用户有权使用的 SRT、WebVTT 和 B 站 BCC JSON 字幕文件。文件在浏览器本地解析，保存为带时间戳的逐字稿，按 BV 号与分 P 去重；字幕档案可以独立于 AI 笔记存在。

当前版本不自动请求 B 站未公开字幕接口，也不自动下载远端视频。用户可以导入合法取得的字幕文件。本机转写任务已实现，真实 Mac 中文媒体成功转写仍待验收。

## 本地 Whisper 转写（P0.2）

本地转写引擎使用用户自行安装的 ffmpeg 与 whisper.cpp。模型由用户自行下载并配置，LifeOS 不自动下载模型，不上传媒体文件，不调用 GPT。当前版本已接入本机媒体上传、持久化任务、进度、取消、失败状态和中断恢复 UI。真实 Mac Whisper 成功转写仍待 L3 验收。

环境变量（配置在本机 .env.local，不提交到仓库）：

- LIFEOS_FFMPEG_BIN：ffmpeg 可执行文件绝对路径。
- LIFEOS_WHISPER_CLI：whisper-cli 可执行文件绝对路径。
- LIFEOS_WHISPER_MODEL：ggml 模型文件绝对路径。

用户需要选择自己有权使用的本地媒体文件。LifeOS 不下载 B 站视频，也不访问 B 站未公开字幕接口。
### 本机安装与启动

Homebrew 环境可安装 FFmpeg 与 whisper.cpp：

```sh
brew install ffmpeg whisper.cpp
command -v ffmpeg
command -v whisper-cli
```

将上述命令返回的绝对路径，以及自行下载的 ggml 模型绝对路径写入本机 `.env.local`：

```dotenv
LIFEOS_FFMPEG_BIN=/absolute/path/to/ffmpeg
LIFEOS_WHISPER_CLI=/absolute/path/to/whisper-cli
LIFEOS_WHISPER_MODEL=/absolute/path/to/ggml-small.bin
```

重启 LifeOS 后，在「知识精读 → 添加链接 → 本机转写」选择本地媒体文件。支持 MP4/MOV/M4V/MKV/WebM/AVI 与 MP3/M4A/WAV/FLAC/OGG/OPUS/AAC；单文件最多 512 MiB，音频超过 3 小时将明确拒绝，请先分段；不会将截断结果保存为完整逐字稿。LifeOS 只处理用户主动选择的本机文件。

任务失败时查看界面给出的配置或媒体错误。服务重启后任务显示「等待确认」；先在 macOS 活动监视器确认 ffmpeg 和 whisper-cli 已退出，再执行恢复清理。模型与媒体文件由用户自行管理，LifeOS 不自动下载模型或 B 站视频，不调用 GPT。

远端 CI 已验证上传、缺少本机配置时的失败收据和刷新后状态持久化。真实 Mac 媒体识别准确率、耗时、内存、温度、主动取消与恢复仍待本机 L3 验收。
### 归档失败与收据容量（V2 P0b 候选）

本机识别成功后先在专属私有工作目录保存校验过的结果。当资料库容量、重复来源或存储错误阻止归档时，任务显示「待保存」，可点击「仅重试保存」，不再次运行 Whisper。待保存任务占用单任务锁；先解决容量或存储问题，再重试。24 MiB 档案上限保持不变，当前没有新增档案删除或自动扩容。服务中断后，明确确认旧进程已退出；存在已校验结果时恢复为待保存，遇未知结果或安装版本变化保留文件并提示人工检查。

近期收据最多 100 条。安全的旧终态收据迁入同一私有数据目录的 history 子目录，原记录保留；未完成、待保存及含残留工作文件的收据不迁移。默认保留卸载仍保护整个业务目录。完整新版本 CI 与 Mac 实机验收待执行。
