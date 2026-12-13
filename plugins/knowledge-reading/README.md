# 知识精读 0.1.0 候选

本机桌面使用。运行以下命令后在「插件管理 → 插件目录」检查并安装生成的文件，启用后从侧栏打开「知识精读」。

```sh
mkdir -p .lifeos/exports
pnpm plugin:pack plugins/knowledge-reading/host-package .lifeos/exports/reading-$(date +%Y%m%d-%H%M%S).lifeos-plugin
```

1. 添加链接，粘贴完整 B 站视频地址。复制规范链接时会检查本机重复项，保留分 P。短链请先在浏览器打开。得到大脑搜索 BV 号可能漏掉已收录的同一视频，请同时核对标题。
2. 打开得到大脑。复用已有笔记，或点「添加链接」粘贴后自行点一次「生成笔记」。提交结果不明时先查列表，遇到登录、额度或权限提示请停止。插件不会请求 API 密钥、调用 GPT 或后台重试。
3. 桌面 Chromium 扩展管理中加载本目录的 extension 子目录（旧版需重新加载）。保持一个 http://127.0.0.1:3000/apps/knowledge.reading 页面及添加链接弹窗开启，填入视频地址；其他本机端口在助手内填写。得到大脑详情先查看「笔记内容」，再切换至「链接原文」，点击「提取并发送至 LifeOS」，按需同意可撤销的回环访问权限。助手仅主动读取当前页、向指定本机标签页的打开弹窗发送预览，无凭据读取、远端写入、正文剪贴板或持久化。Chrome 回环权限匹配不限定端口，代码限定用户输入端口和固定路径。未送达时检查弹窗、端口、草稿后重试；不要重复生成。页面变化时改用手动输入，助手在浏览器内独立移除。
4. 收到预览后，从笔记来源打开视频，复制实际视频地址以校验 BV/av 与分 P，核对预览后确认导入。两个地址均由用户提供，无法证明第三方内容真实性。重复视频或重复笔记 ID 均拒绝覆盖。

宿主只接受同源回环请求。浏览器和登录会话在桌面，服务端无需浏览器。1Panel 容器请将插件存储持久化，只绑定本机回环并使用本机隧道，保持私有目录 0700、文件 0600。暂未验收外部域名、反向代理或容器部署。文本以明文存放在 LIFEOS_PLUGIN_HOME 下的专属 business 目录，请加密备份。字幕文件上限 8 MiB（读取前检查文件大小），单字段上限 200 万 UTF-16 单元、请求 12 MiB、档案 24 MiB。默认保留卸载，清理必须二次输入插件 ID。此操作仅影响本地专属目录，远端笔记保留。


## 本地字幕文件导入

知识精读支持导入用户有权使用的 SRT、WebVTT 和 B 站 BCC JSON 字幕文件。文件在浏览器本地解析，保存为带时间戳的逐字稿，按 BV 号与分 P 去重；字幕档案可以独立于 AI 笔记存在。

当前版本不自动请求 B 站未公开字幕接口，也不自动下载远端视频。用户可以导入合法取得的字幕文件。音视频文件的 whisper.cpp 本地转写适配器仍在 P0 开发中，尚未作为已交付功能。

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
brew install ffmpeg whisper-cpp
command -v ffmpeg
command -v whisper-cli
```

将上述命令返回的绝对路径，以及自行下载的 ggml 模型绝对路径写入本机 `.env.local`：

```dotenv
LIFEOS_FFMPEG_BIN=/absolute/path/to/ffmpeg
LIFEOS_WHISPER_CLI=/absolute/path/to/whisper-cli
LIFEOS_WHISPER_MODEL=/absolute/path/to/ggml-small.bin
```

重启 LifeOS 后，在「知识精读 → 添加链接 → 本机转写」选择本地媒体文件。支持 MP4/MOV/M4V/MKV/WebM/AVI 与 MP3/M4A/WAV/FLAC/OGG/OPUS/AAC；单文件最多 512 MiB，最多处理前三小时。LifeOS 只处理用户主动选择的本机文件。

任务失败时查看界面给出的配置或媒体错误。服务重启后任务显示「等待确认」；先在 macOS 活动监视器确认 ffmpeg 和 whisper-cli 已退出，再执行恢复清理。模型与媒体文件由用户自行管理，LifeOS 不自动下载模型或 B 站视频，不调用 GPT。

远端 CI 已验证上传、缺少本机配置时的失败收据和刷新后状态持久化。真实 Mac 媒体识别准确率、耗时、内存、温度、主动取消与恢复仍待本机 L3 验收。