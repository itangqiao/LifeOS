# 插件中心 P0 缺口清单


## 插件中心交付协调专项（2026-12-12，候选）
- 用户明确批准集中插件发现、安装/更新、依赖与部署、导航、PR/分支/CI/Chromium、问题待办和多窗口交付；复用现有 Supervisor/页面/API，采用 1Panel 分层表格与详情抽屉。基线 main a24950e6，#130/#132/#133 已合并，联合 Business 48857480769 attempt2 通过；此前 response.text() 偶发超时仍为已知风险，main tree bd75ed68 与验收树一致。
- 在途 #134–#137 为 WebDeck 标准插件实际迁移，#137 涉及 plugin-center、app-install-guide、API、CSS；本专项独立分支 product/plugin-delivery-center-p0，仅在插件中心接入新增交付 Tab，不接管 WebDeck 的业务/服务修改。整合时保留 #137 生命周期接口和本 Tab，公共文档由集成窗口协调。
- 候选：交付任务按插件、窗口、优先级、状态、PR 与人工验收记录；同插件多窗口进行中/阻塞提示、全局 revision 防覆盖；固定公开仓库 GitHub 只读查询 PR 当前 head、CI 和实际 job step 结论，人工验收与 CI 分离，提交变更时提示复核。私有 .kernel-delivery 记录独立于安装/卸载，无 GitHub 写入、凭据、任意命令或 DB 变更。核心与 Chromium 新增测试待实际 CI。
- P0：①本候选真实核心/typecheck/build/Chromium、跨窗口冲突与四视口验收；②统一生命周期总览、所有插件安装/依赖/运行环境/初始化与更新适配，待 #137 迁移稳定后实现，保留显式授权和备份；③补齐分支/PR 自动发现、验收证据历史与交付全局摘要，保持状态与来源真实。P1 视觉与历史增强；P2 停止无关功能。用户 Mac 和 GitHub 实际网页查询尚未运行确认。


| P0 | 现有依据 | 缺口 / 验收 |
|---|---|---|
| PL-D01 生命周期 | plugin-center / app-install-guide / unified-catalog / api/plugins / Supervisor | 复用安装、启停、依赖、升级、卸载；统一每插件真实状态及操作，所有插件按能力显示可执行/不可用；不伪造进程或绕过数据库权限 |
| PL-D02 部署 | WebDeck check-deployment / initialize / managed controller | 安全显示各插件运行环境与初始化阶段；固定检查、显式授权、预检、失败与保留数据；#137 先收敛服务边界 |
| PL-D03 交付追踪 | GitHub PR/Actions，当前无站内 API | 关联真实 PR，展示当前 head/branch/CI/job step，查询失败或过期明确；按插件和窗口筛选；后续自动发现未关联项 |
| PL-D04 验收 | PRODUCT_ACCEPTANCE / workstreams / CI | 记录提交 SHA、实际步骤、实际结果，人工验收与 CI 独立；禁止自动将绿色 CI 当本机通过；后续独立不可变历史 |
| PL-D05 多窗口 | 独立 branch/PR、手工交接 | 同插件并行提示、revision CAS，禁止静默覆盖；后续跨插件共享文件冲突/合并依赖 |
| PL-D06 UI | ProductTabs/Status/Skeleton/表格/Shell | 详情抽屉、状态/优先级/插件筛选、空忙错态、四视口与键盘，保留旧操作入口 |

当前第一切片只完成 D03-D05 的手动关联与记录候选及 D06 交付 Tab；D01/D02 全量统一、真实证据自动归档尚未完成。没有生成任何真实用户任务；CI 使用虚构任务。GitHub 查询为固定公开仓库只读，无令牌，受 GitHub 限流及本机网络约束。最多100条本地记录；同一记录可更新，不是完整历史审计。卸载业务插件不会移除协调记录。不同设备数据同步不在本切片。

## P0 实际 CI 与并行协调（2026-12-12）
- #138 e25fb73：Foundation 48865098456 核心 479/479、typecheck/build 已通过，application job150266122024 在详情抽屉交付状态 accessible name 精确匹配失败；新增显式 aria-label，保留原 selectOption 断言。OCI job150266121592 在 Docker Hub auth.docker.io 拉取 busybox 认证请求超时，不修改执行器或放宽门禁。Business 48865098457、Family 48865098537 通过。新提交 CI 待验。
- 安全审查：更换已保存任务的插件/PR 必须清空旧人工验收与证据并重新记录，服务端与 UI 双重校验；拒绝后原记录保持完整，补核心测试。此前私有权限、symlink 拒绝、revision 并发及真实 head 查询 fixture 均通过；真实 GitHub 页面查询尚待。
- #137 0524ca9 五项 CI 成功，HTTPS job150248210646 真实原生单 HTTPS 宿主、旧账号/数据、React UI、启停/重启、停用自动停止与保留重装通过。#137 base 仍早于当前 main，保持 Draft，由迁移窗口负责对齐和清理；本专项暂不改共享生命周期接口。P0：先验收 #138、协调 #137 最新基线与最终合并，再整合生命周期总览、实际部署状态；不新增业务。Mac 本机未验。

## #138 联合 CI 复验（2026-12-12）
- c67f2d5 Foundation 48866250685 成功，480/480、真实 application job150270233491 交付持久化、筛选、抽屉、跨窗口冲突、旧 revision 拒绝通过；Family 48866250745 成功。Business 48866250674 job150270233058 在原家谱 fixture line68 遇到 store locked；此前网络实际 runner 已通过。仅将 fixture 的 FilesystemSupervisor 使用与 Web API/网络 fixture 相同的 500ms 有界等待，保留所有断言、不修改生产锁和业务数据。新 CI 待验。
- B 独立 #139 072593d 复用统一目录和现有状态接口；C 核实真实 PR/Actions REST 结构，当前 Linux 容器 api.github.com DNS 不可用；站内实际 live 查询需 CI。#137 保持独立集成窗口，禁止覆盖共享文件。

## GitHub 交付证据 P0（独立 C 候选，2026-12-12）
- 基于 A 291fd03；通过 GitHub 实际 REST 读取 #138 c67f2d5 及 head_sha Actions 列表，字段、仓库与 job attempt endpoint 符合现有查询契约；本地 Linux 容器 api.github.com DNS 失败，未冒充站内 live 成功。
- 新增独立 CI live probe 使用真实公开 GitHub、固定仓库/PR 精确 SHA、当前运行结果，外部可用性独立呈现；无 token 或 GitHub 写入。真实 Chromium 增加显式 UI fixture 核对 head/attempt、workflow 与 browser step 结果分离、503 清空旧证据；fixture 明确不是 live。原本跨窗口 revision CAS 已通过。新 CI 待验；合并前须实际读取 live job 日志，避免把 continue-on-error 的 workflow 总体状态误作成功。

## P0 最终本机交付及缺口核查（2026-12-12）
- 主线 70c61d8 Tree 03ba231，Foundation 48942136419 实际 481/481、交付协调、并发保护、生命周期抽屉通过。#137/#138/#140/#139 均已合并；#142–#145 清理独立服务并统一部署文档。#149 cbc34cf Foundation/HTTPS 成功，Business 48941855210 job150528506531 再现 network-workspace-browser-smoke.mjs:44 response.text() 等待 300s 超时；已请求原失败任务重跑。#149 由原窗口负责，当前分支不覆盖其组件。
- 本候选仅消除网络 fixture 对真实 POST 响应的二次 CDP body 读取；保留真实确认、HTTP 200、页面完成（开始按钮重新可用且无执行响应错误）、同一 ID/revision 持久化报告、移动及停用门禁，GET 有明确超时。CDP 等待的深层原因尚未完全证实，需实际联合 CI。生产网络探测、认证、锁、数据库均不变。
- 生命周期详情补齐实际观测时间、未安装/未观测的明确状态、各插件独立数据库适用性和部署检查指引；复用现有业务 recipe、运行健康和原只读预检，不自动执行命令、访问外网、初始化或迁移；新增 Chromium 检查。统一初始化/升级执行仅现有固定受信注册包可用，其他插件生成/刷新及 PG17 初始化仍需显式终端操作，自动发现和验收不可变历史仍缺。真实截图与新 CI 待核。
- 本环境 Linux，无法访问用户 Mac 的工作区、证书、数据库、进程及真实浏览器；不宣称实机通过。正式本机使用 docs/SETUP.md#webdeck-正式本机部署；先核对工作区及备份可恢复，再冻结依赖、原私有环境只读预检、构建、统一 HTTPS 启动和实际浏览器回归。#149、候选 CI 与 Mac 实机验收优先，P1/P2 暂停。不要为验收建立真实账号或收藏，使用既有数据或明确授权的隔离 fixture。
