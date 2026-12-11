# D · AI 情报固定历史读取（#101/#98）

2026-12-11；独立叠加 A #105 固定 e823f1885c16240ca79461c6733a07211f0e0da2。按 A 接口评论 7612836998，复用其 product-workspace 投影及既有 product/membership/review readers；#104 收件箱保持独立。无新采集、调度、写入权限或共享依赖。

- GET /api/intelligence-history 无参默认北京时间今日，或唯一 day=YYYY-MM-DD。拒绝未知/重复/未来/非法日期（400）；停用/缺失插件（403）；私有档案损坏/锁竞争（503）。本机 checkLocalRequest、no-store；返回 IntelligenceProductResponse，确认状态仅 reviewed/pending，不返回 receipt 路径。
- 生命周期由既有 catalog 锁覆盖读取，并在已存在 .kernel-daily 内复用 .daily-task.lock，防止独立可信 CLI 发布竞争。固定 product-history/membership-history/review 私有目录，检查 owner、mode、无 symlink，复用 readers 的记录校验和容量限制；缺失为空，未知/损坏不伪装空。GET 不创建业务档案或确认记录；仅临时合作锁。原有读函数处理内容边界。
- 4项新增确定性测试：日期/边界、空与停用、真实临时归档及确认状态、忙锁/符号链接/损坏拒绝。尚未执行，CI 待确认；未访问用户数据。Core 接入正式页面及真实 Chromium 日期检索、失败与停用回归；#105 合入后 retarget。A-05 本机 Worker/08:00 另验。P1/P2 暂停。

## 集成验收
#106/#105/#104 已合并。同步当前 main cc9bb7d039858a01c8bdc87ad379e9b25a1dd4e3，保持独立文件与既有安全门禁，启动对 main 的实际 CI；旧 head 未触发 CI，新提交尚待验证。禁止将 fixture 视作用户本机验收。
