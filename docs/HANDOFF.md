# LifeOS — 当前开发交接

更新：2026-12-11，I-26 开源复用协调。实际 Git/PR/CI 优先于快照。

## 快速恢复
读 AGENTS、ROADMAP、PRODUCT、本文件、相关 workstreams；独立分支/worktree，固定 SHA、实际 job、依赖/审查验收；禁止强推、覆盖并行成果或提前开放权限。P0/P1/P2 保留。

## 本轮主线
- #80 固定42917e5，Foundation48629089434 四job成功，合并5862d7f，dev.52 I-25 原审查档案保留（含旧 TypeScript 阻塞，不作为当前状态）。
- #78 固定02f4af4，Foundation48630509112 四job，core149452834648 实际403/403，application149452835108 类型检查、构建及实际 Chromium 执行/持久取消/页面不变（确定性 HTTP fixture）通过；独立真实官方来源48630509176 job149452834135 实际 Published official collection task; historical sources: 0；三业务48630509160、家谱48630509192 成功；无未决线程，合并42a436f。旧 TS2339 已解决。
- #78 仍仅可信本机 loopback，固定 ai.intelligence.refresh、明确预览/CAS、持久收据、合作取消、显式恢复；取消不保证立即终止外部请求，unconfirmed 不盲重试，遗留锁禁止自动删除；无后台调度、生产认证或动态授权。
- #82 原3a71acb Foundation48631698307 四job成功；因 #80 全局文档重叠，本分支基于42a436f 保留 I-25 历史和原专项审查增量，重新提交并等待此合并候选 CI。详见 [OSS_REUSE_AUDIT](OSS_REUSE_AUDIT.md)。无代码/依赖/权限修改。七项业务排除保持。

## 在途
- #82 已合并1e10cbd（d302343 Foundation48632633293 四job成功，合并后 main48633266981 查询时运行）。#81 d416cbc 家谱双地区查询保持原 C 分支独立验收；#60 180e643 自建SQL预研暂停。其他分支以实际 PR 为准。

## 分级待办
### P0 — 必须解决
- [x] #82 最新文档合并候选四job通过并合并；#78 合并后 main Foundation48632425616 成功。
- [ ] #82 合并后 main 回归及 pg-boss 独立候选 CI。
- [ ] 用户本机拉取、重启、真实三应用和家谱编辑验收（需操作者环境）。
- [ ] pg-boss 单任务隔离验证：固定版本、独立 PostgreSQL 17、无业务授权；明确队列与现有任务收据的边界，失败/重复投递/取消/重启安全。未通过不接生产。

### P1 — 主要功能
- [ ] 真实调度须先有持久授权/撤销、绑定安装实例、幂等/未知结果处理；再复用 #78 handler，不增平行任务中心。
- [ ] 网络真实探测与家谱统一 Broker；按实际入口最小认证/authority/lease；按需 shadcn/ui。
### P2 — 暂缓
- [ ] 无业务收益的运行 profile、SDK、视觉和地区扩展，整站 fork、框架迁移及 #60。

## 继续/暂停判断
仅继续合并验收及真实调度最小切片；A/B/C 先实际使用，非必要扩展暂停。未访问用户本机/生产DB或私有数据。公开仓库禁止真实个人资料、诊断日志和密钥；卸载默认保留数据，删除二次确认，共享资源保留。1Panel风格、Next.js/TS、node:test+Playwright。

## I-27 独立调度验证
- 固定 pg-boss 12.41.0，PG17 临时服务与真实 #78 fixture handler，独立脚本/CI；无生产调度、共享依赖或权限修改。详见 [pg-boss 验证](workstreams/kernel-pgboss-fixture.md)。最新专项 CI 待实际结果；#81 和 #60 保持原归属。
