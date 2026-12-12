# P0 本机正式部署前检查

当前执行入口以 [正式本机部署指南](../SETUP.md#webdeck-正式本机部署) 为准。

`npm run --prefix plugins/webdeck/runtime check:deployment` 只读检查统一宿主 TLS、专用 PG17 角色与已初始化 schema。独立 UI 构建、旧双域和专属生产服务均已删除。保留已有数据库与认证 secret，禁止将管理员连接传入生产启动器。证书信任、DNS、端口监听和实际账号登录须本机验证。

2026-12-12 最终验收：#137 完成原生宿主、统一 HTTPS、插件生命周期与真实 fixture 浏览器验收；#142 合并提交 `fb731cd` 将 Better Auth/PG17 运行依赖、初始化/迁移/只读预检及 HTTPS/PG smoke 归属 `plugins/webdeck/runtime/`，删除旧 `services/webdeck/`。#142 的 Foundation、WebDeck HTTPS、PG17 隔离、Business Apps/Chromium 四组 PR CI 全部通过。合并后主线 Foundation CI `48892649076` 的 application、core、OCI 通过；AI 情报实时来源探测因外部官方来源返回 403 失败，与 WebDeck 无关。自动化浏览器使用隔离 fixture 账号和数据库；个人 Mac、真实账号及收藏仍待本机验收。

## 历史候选记录（仅供追溯；以下为 #137/#142 之前的方案，不作为当前操作依据）
基线 #130 7a8784f。使用私有 shell 配置已有托管环境，执行 `npm run --prefix plugins/webdeck/runtime check:deployment`。复用固定运行环境检查、Node/冻结直接依赖、UI 构建产物、HTTPS key/cert 匹配、证书有效期/hostname、真实 PG17 运行角色及已初始化 schema 只读访问。禁止迁移、生成账户、启动服务和传递管理员 URL；终端仅输出检查阶段和固定缺失项。真实 HTTPS CI 增加已初始化隔离库通过及证书缺失拒绝测试。候选待 CI，本机未执行。证书信任链、DNS、端口监听与真实登录仍需实际验收；该检查不能证明服务已经启动。

本工作流独立于 B 安装校验，仅修改服务 CLI 与对应测试。#130 合并后重定向主线并验收。

验收 3589723：Foundation application job150222069961 在旧 AI refresh fixture 与 Chromium 页面轮询并发时报告 store locked；前序真实插件生命周期已过。仅 fixture Supervisor 使用既有 500ms 有界等待，与 HTTP manager 一致，不改生产锁策略、不重试业务写入、不跳过断言。新提交 CI 待验。


## 2026-12-12：运行时依赖归属收敛

将 Better Auth、PostgreSQL 适配器、显式初始化/迁移/账号配置工具、只读预检及 HTTPS/PG 集成测试迁入 `plugins/webdeck/runtime/`。它们属于 WebDeck 标准插件的运行与运维依赖，保留独立冻结 npm lock 以隔离依赖；生产服务仍由 LifeOS 原生宿主启动，插件自身不创建独立监听器。统一 CI、README、SETUP 与本预检指南已切换到插件内路径。未修改任何数据库、认证数据或密钥。
