# Monorepo / 插件物理隔离 P0 候选

2026-12-13，基于 #170 head c02f5dcd02bf18b5dce8ac637e0a97a8539d4c02，main d421f8b。已有 pnpm-workspace.yaml 三个 glob；根 lock 原仅根和 SDK importer。核实 AI、网络、家谱、WebDeck、example 根插件目录均缺 package.json；WebDeck runtime 内另有 Better Auth/PG 独立 package，保留原安装机制。当前开放 PR 查询返回 #170。尚未完整枚举 Git tree，非完整全仓审计。

本候选集中知识精读 UI、HTTP 实现、转录服务、五个原单元测试、浏览器测试、两个夹具、专属历史文档，保留原 API、ID、manifest、业务路径、锁及授权语义。根通用测试 discovery 保持原 CI 命令；新增试点文件归属及显式导入检测。Workspace package 使用原根依赖版本，锁仅新增 importer，冻结安装待验证。保留 host-package 静态 marker（pack:marker），实际 Next 编译及固定受信 Supervisor 仍为宿主，不能声称独立原生构建/物理卸载。旧 docs 路径留链接。

P0 下一步：真实 Foundation L3、冻结安装/typecheck/build、Chromium 原生命周期（启停/保留重装/清除/转写失败）及数据证据；协调 #170 合并顺序，独立 Draft，不修改在途原分支。P1：通用注册/路由与可卸载独立运行产物，明确保留受信资源边界、真实执行及任务回收；Mac 真实联用需本机权限。P2：按 AI、网络、家谱、WebDeck 实际清单逐步迁移，禁用任意代码加载及新业务。未改实际用户数据，当前 Linux GitHub DNS 失败、无 pnpm，本轮未运行完整构建与测试。


## 64c2900 CI 实际结果与针对性修复

Foundation 49058378732：scope/core/OCI 通过，core 544/544（含插件专属测试发现与边界守卫）；application 冻结安装、typecheck、build 通过，Chromium 在本机转写缺配置失败后 reload 第85行 openAdd 超时；截图归档跳过。#170 c02f5dc 的 PR 四 workflow 成功，仍 Draft。源码发现页面读取对 409 有限重试，但两读取 API 将 store locked 归为 503，且测试刷新时外部轮询与页面初始化争用同一 fail-fast 外层锁。候选仅将两个 GET 的明确锁竞争映射 409、先完成真实 UI 初始化和失败状态显示再核对真实持久化收据，增加超时页面诊断。锁、写入/权限/数据保护、原断言均不改变。具体竞争归因仍需新 CI 证实；不重跑旧树。独立原生运行产物、通用注册、任务回收及实际物理卸载仍为未完成门禁。