# LifeOS — 当前开发交接

更新：2026-12-11，第五十轮（I-23）。实际 Git/PR/CI 优先于快照。

## 快速恢复
读 AGENTS、ROADMAP、PRODUCT、本文件与各独立 docs/workstreams/。独立分支/worktree；集成窗口按最新 head、实际 job、代码、依赖与未决审查固定 SHA 合并，维护全局文档。禁止强推、覆盖他人分支、提前开放生产权限。P0/P1/P2 与继续/暂停判断必保留。

## 本轮主线
- main 7e3c5d0ef415963ad9b9df5b065578627fa0ad81。#72 固定5dbc72f，Foundation48620953117 四job、377/377；三项真实临时目录锁回归，三业务48620953166 与家谱48620953264 成功，合并0b82366。Web/静态来源内层锁最长500ms；CLI fail-fast、外层锁及token不变，不重试业务写入或删锁。
- #73 固定20c67fb，48621154321 四job成功，合并2f9ce31；dev.49 入主线。
- #69 固定7a0ff22 旧网络job149417836334 实际 activation HTTP409 store locked。保留B原分支，独立 feat/network-integration-lock-7a0ff22 / cbfc003，基线2f9ce31与7个B原始blob双父合成；网络48621830883 job149421901933 实际静态、移动、离线原型及origin隔离成功，Foundation48621830715 四job、PG48621830653 成功。固定SHA合并b16cbbb；实际tree 1d35ad9f29cdef471da87a6c21404f070f65a82e 与验收树完全一致。该次409有证据，其他历史超时不能全部归因。离线配置导入导出与历史证据预览，不授权执行、不保存、不读取用户文件。
- #71 固定最新314f17e，Foundation48621954661 四job、384/384；PG48621954778、Family48621954803、三业务48621954788 成功。实际OCI job149422331571 验证 bound offline service liveness/drain/cleanup、mixed parent卸载及旧工具恢复。此前2d255ec PG48621008008 真实 cross-process grant/lifecycle lock、CAS、权限漂移及保留行通过；最新PG仍成功。23个D独立增量，无未决线程，合并7e3c5d0。
- #71 内部持久 grant绑定主体/安装实例/revision/manifest/resource/operation/expiry，撤销与生命周期锁持有至数据库COMMIT；16项namespace审查。offline-service-v1 仅 managed service、精确审批、最长60秒，无网络/UI/DB、只读受限容器；收据绑定实例/revision/manifest hash/image ID。advisory liveness不能授予资源。生产 service profile、真实lease、认证、驱动、受控通信与专用数据库完整安全仍关闭。
- 最新 main PG48622559584成功；Foundation48622559472及Family48622559594查询时运行中。七项排除保持，dev.50 开发检查点。

## 在途
| PR | head | 状态 | 内容 |
|---|---|---|---|
| #74 | eacfedd | Draft | 重庆永川地区与历史称谓，尚未审查 |
| #60 | 180e643 | Draft 暂停 | 旧自建SQL与统一Broker不同；后续复用固定档案Broker |

## 分级待办
### P0 — 必须解决
- [ ] 用户本机拉取、重启、实际三应用与独立家谱编辑验收，需要操作者环境。
- [ ] 真实动态业务接入前建立权威 runtime lease、认证主体、受控通信及任务授权/停止；#71 offline liveness仅观察。
- [ ] 最新 main 与 dev.50 文档 CI。

### P1 — 主要功能
- [ ] 实现最小受控动态业务入口与可实际执行的任务中心，优先一个闭环，避免堆叠纯预研。
- [ ] 真实用户网络/代理/双主机与工具验收；自动日报调度及通知依赖权限契约。
- [ ] 家谱持久化通过统一Broker适配，旧#60暂缓；#74 按实际来源与用户业务范围验收。

### P2 — 可暂缓
- [ ] UI、安装、快捷操作、SDK细节及重复离线原型。

## 继续/暂停判断
静态三应用和本机独立家谱编辑已经具备开发环境使用条件，优先用户实际验证。继续开发重点是正式受控动态运行/任务闭环；P2暂停。可信合作本机锁、禁止盲删锁，真实个人资料、密钥、诊断报告不得提交公开仓库。生产数据库和动态权限未经授权验收保持关闭。

## 长期决策
DLC、父子依赖、物理卸载、默认保留数据及二次确认清除、共享资源保留；1Panel风格、Next.js/TS、node:test + Playwright。远端审查与隔离CI，未访问用户本机或生产数据库。
