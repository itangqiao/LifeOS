# A #98 · 正式本地收件箱第一切片
基于 #96 85da39bc889f5780e59cf7917489ef0d0a92ecc6。新增固定本机 GET、已启用 AI 检查与生命周期外锁，严格限定 .kernel-daily/inbox、复用 readLocalInbox，不读取任意路径，不写业务数据，不开放网络或新增任务授权。原生列表/日期分组、来源/标题/日期筛选、分页、刷新、空态/失败；直接入口 /apps/ai.intelligence/inbox，待 Core 将 IntelligenceInbox 接入正式工作区 Tab/导航（A 不改共享文件）。当前只展示本地入箱收据，尚未实现完整日报/历史详情及来源正文。新增确定性测试，未实测；用户真实 08:00 入箱待验收。#96 合并后重核并 retarget main。
P0：真实 CI、浏览器、Core 接入、日报/历史与来源；D Worker 真实验收。P1：外部通知独立授权。P2 暂停。
