# D · 正式家谱可信档案（#101/#100）

2026-12-11；基线 main 4a33519，#103 已合并。复用 resource-port、规范档案、private-files、加密备份和 Supervisor catalog/static 锁及原 business/keep/purge 事务。固定家谱 0.1.0 native 安装，兼容已安装的无资源声明静态版本；宿主延迟登记单一专属 business 目录，owner 签名使用现有安装兼容规则，不引入通用 broker、SQL、第二套存储或开放静态 sandbox。正式 UI 由 C/Core 接入，不运行额外 prototype 服务。

## 接口
GET /api/family-archive 无参数，返回 {installationRevision,version:null|string,family:null|Family}。缺档案为空，只有显式 initialize 才创建。全部同源回环、本机可信单用户、no-store；POST JSON 上限 544 KiB（加密备份 base64），严格 action 和字段，无路径/URL/资源 ID。版本绑定安装实例、状态版本及随机持久版本。

- POST {action:'initialize',installationRevision,confirm:'family.graph'} → snapshot，从本人开始；存在即冲突。
- POST {action:'preview',version,patch} → FamilyResourcePreview；POST {action:'commit',version,patch,candidateDigest,confirm:candidateDigest} → {status,version}，使用既有 patch，确认后 CAS；GET 重开。
- POST {action:'backup',version,passphrase,confirm:version} → {backup:base64}（既有加密备份格式，可离线保存），口令 16–1024 UTF-8 字节，不记录日志、不持久化。
- POST {action:'restore-preview',version,installationRevision,backup,passphrase} → {candidateDigest,counts}；POST {action:'restore',version,installationRevision,backup,passphrase,candidateDigest,confirm:candidateDigest} → snapshot。version 允许空档案 null；覆盖当前档案需明确确认，提醒先备份；同一候选摘要绑定当前版本，恢复产生新版本。口令及加密备份仅在本机传输。禁止浏览器缓存或日志存储真实资料/口令。
- 400 参数/编辑/备份校验，403 未启用或不兼容安装，409 冲突/未确认写入，503 存储/锁异常。未知结果必须重新 GET，不自动重试。

## 生命周期与数据保护
固定 business/<family.graph hash>/current.json 私有 0600，规范档案字节加随机 revision 同一文件原子替换，目录 0700，no-follow、owner、单链接、容量验证。首次登记复用既有事务/owner.json；只读不创建家谱目录。当前档案保存不保留无限明文历史，显式加密备份用于恢复。keep-data 卸载保留，重装当前档案可读但旧版本失效；purge 必须原 Supervisor 二次确认，清除专属目录，其他插件不受影响。旧独立编辑器文件不自动导入/删除；兼容原 CLI 加密备份。可信同 Unix 用户/本机操作者为边界，不用于公网、多用户或共享电脑。过程崩溃/锁遗留按既有显式恢复规则处理，禁止盲删，未知结果重开核实。

## 验收
新增四项临时真实 store 确定性测试（初始化、CAS、重开、启停、卸载保留/重装/确认清除、加密备份恢复、路径与符号链接拒绝）。CI 未验证，实际家庭数据未访问。C #100/Core #97 按接口实现正式入口及 Chromium 联合验收；用户真实本机数据与部署仍待操作者。#108/#109 已合并。P0 CI 与必要修复，P1/P2 暂停。
