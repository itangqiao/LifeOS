# ADR 0001 — 核心框架及插件策略

日期：2026-12-10。状态：接受（设计决策）。

采用 Next.js + TypeScript、PostgreSQL、1Panel 风格 UI。采用稳定基座、SDK、Supervisor、独立插件包；相较于传统前后端分离，首期可降低工程负担。独立运行插件需解决 Next.js 构建期边界，隔离、升级、卸载及数据保留必须通过实际测试。必要时引入 Docker 或独立 Agent，避免初期微服务化。
