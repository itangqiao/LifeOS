# AI 产品情报（独立插件）

## 当前可用范围

- ChatGPT 官方产品公告、模型动态、Codex 正式版与近期发布。
- Plus / Pro / Go 会员政策与 ChatGPT/Codex 用量文档证据。
- 本机采集、独立历史、差异时间线、离线日报、人工确认及本地收件箱。
- 独立无脚本静态插件页面，桌面与移动端可查看；由可信本机 CLI 显式采集与刷新。

官方入口： [ChatGPT Release Notes](https://help.openai.com/en/articles/6825453-chatgpt-release-notes)、[Model Release Notes](https://help.openai.com/en/articles/9624314-model-release-notes)、[Codex Releases](https://github.com/openai/codex/releases)；会员四源见 [MEMBERSHIP.md](MEMBERSHIP.md)。保留首版 Gemini CLI 历史兼容请求及数据，不增加已排除的业务。

## 快速使用（可信本机开发环境）

需要 Node >=22.16、pnpm 10.11.0、能访问公开官方来源的网络；无需 API 密钥。仓库根目录执行：

```bash
pnpm install --frozen-lockfile
pnpm dev
```

另开终端，在同一仓库、使用同一 LifeOS 存储配置。首次运行建立基线；单次授权包括本地收件箱写入：

```bash
node --experimental-strip-types plugins/ai-intelligence/daily-task-cli.ts .lifeos/intelligence-task --confirm-local-collection --confirm-local-inbox
```

stdout JSON 包含日报 output、观测日、实际成功请求数、入箱状态。打开 output 指向的私有 HTML 即可阅读日报。首次观测零候选是正常结果；明确入箱授权时仍建立空收件箱目录。去掉 --confirm-local-inbox 则只采集和生成日报，生成统一报告时省略显式 --local-inbox（若目录尚不存在）。

首次生成标准安装包：

```bash
pnpm ai:intelligence .lifeos/exports/ai-intelligence-$(date +%Y%m%d-%H%M%S).lifeos-plugin \
  --product-history .lifeos/intelligence-task/product-history \
  --membership-history .lifeos/intelligence-task/membership-history \
  --review-ledger .lifeos/intelligence-task/review \
  --local-inbox .lifeos/intelligence-task/inbox
```

访问本机 LifeOS 的 /plugins，选择生成的文件，核对 ID ai.intelligence 后安装、启用、打开独立页面。已有安装直接使用下方刷新，避免重复安装。静态插件 Manifest 仍为 0.1.0/native，无运行时权限或业务资源声明。安装包生成会额外采集六个产品请求；成功或历史证据各自标记，会员及历史区使用既有档案。

## 日常更新与失败恢复

每次需要更新时显式执行上述 daily-task 命令，再刷新已启用插件：

```bash
pnpm ai:intelligence:refresh --confirm-local-refresh \
  --product-history .lifeos/intelligence-task/product-history \
  --membership-history .lifeos/intelligence-task/membership-history \
  --review-ledger .lifeos/intelligence-task/review \
  --local-inbox .lifeos/intelligence-task/inbox
```

刷新会再次采集六个产品请求，并使用已安装页面的 SHA-256 与状态版本核对；有对应最近成功基线时允许部分失败并显示历史证据。缺少旧来源失败基线、所有产品来源失败或 CAS 冲突时保留原页面；旧版无结构化基线需一次相应来源成功刷新。新模型源首次失败可明确显示暂无基线。刷新后重新打开插件或刷新浏览器。

日报状态 complete / partial / unavailable 独立于本地入箱状态。退出码 0 表示报告操作完成（可能部分来源失败）；1 为执行异常；2 为全部请求失败且已留档；3 为入箱失败、报告及既有档案仍保留。退出码 3 时按 stdout 的 inbox 中失败观测日执行以下命令（日期示例替换为实际日期）：

```bash
node --experimental-strip-types plugins/ai-intelligence/daily-task-cli.ts replay-inbox .lifeos/intelligence-task 2026-12-11 --confirm-local-inbox
```

离线补投复用稳定候选 ID，无需重新联网或生成日报。损坏档案、身份冲突、遗留锁、容量耗尽需人工核查；禁止盲删锁或覆盖历史。跨午夜按两观测日分别处理入箱，日报默认输出较晚日。具体离线回看、人工确认、保留限制见下列专题。确认账本与本地入箱独立。

## 已知边界

公开文档标题与证据索引有长度、时间窗、分类和容量限制；公告日期、发布时间、观测时间及实际生效时间独立。采集失败或滚动窗口消失不证明政策撤回；不推断个人账户剩余额度、地区结算价格或实际权限。匿名 GitHub API 可能限流。日报不是自动调度任务：目前需要本机显式执行；持续授权、调度、外部通知、生产动态前端与资源归属等待 Kernel 正式契约。不得用旧离线服务观察替代权限。

任务根为仓库外部于插件安装包的私有本地目录；静态卸载不会清理其档案、报告、收件箱或账本。使用同一任务根及相同历史参数，停下全部写入者再备份整个任务根；不要提交 .lifeos、真实数据、生成报告或凭据。自动清理及数据迁移未开放。先验证自己的本机使用链路，再决定是否继续扩展。

## 专题文档

[单次日报与恢复](DAILY_TASK.md) · [历史归档及日报](DAILY_ARCHIVE.md) · [历史及确认](HISTORY_REVIEW.md) · [本地收件箱](LOCAL_INBOX.md) · [会员历史](MEMBERSHIP_HISTORY.md) · [来源恢复](SOURCE_RECOVERY.md) · [模型与时间线](MODEL_TIMELINE.md)
