# P0 本机正式部署前检查

基线 #130 7a8784f。使用私有 shell 配置已有托管环境，执行 `npm run --prefix services/webdeck check:deployment`。复用固定运行环境检查、Node/冻结直接依赖、UI 构建产物、HTTPS key/cert 匹配、证书有效期/hostname、真实 PG17 运行角色及已初始化 schema 只读访问。禁止迁移、生成账户、启动服务和传递管理员 URL；终端仅输出检查阶段和固定缺失项。真实 HTTPS CI 增加已初始化隔离库通过及证书缺失拒绝测试。候选待 CI，本机未执行。证书信任链、DNS、端口监听与真实登录仍需实际验收；该检查不能证明服务已经启动。

本工作流独立于 B 安装校验，仅修改服务 CLI 与对应测试。#130 合并后重定向主线并验收。

验收 3589723：Foundation application job150222069961 在旧 AI refresh fixture 与 Chromium 页面轮询并发时报告 store locked；前序真实插件生命周期已过。仅 fixture Supervisor 使用既有 500ms 有界等待，与 HTTP manager 一致，不改生产锁策略、不重试业务写入、不跳过断言。新提交 CI 待验。
