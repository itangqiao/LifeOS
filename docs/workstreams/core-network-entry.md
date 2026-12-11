# Core #97 / B #99 正式网络诊断入口
基于 main 4a3351997edfbcd28ff27b417093d7fde02b94b8（#107/#108/#110 已合并）；复用 NetworkProductWorkspace，不新增执行器、存储、权限、依赖或全局 CSS。已启用网络应用在统一 Shell 中增加实时诊断/已保存报告切换；暂保留报告为默认以兼容已有入口和验收，实时诊断不依赖静态服务，状态失败/停用卸载真实组件。浏览器专项复用既有 business workflow：真实主机 API 预览/取消预览/再次确认/基础检测/私有收据/刷新恢复/390px/停用；仅隔离 CI runner，禁止记录真实结果截图或原始私有数据。原三业务回归与 #112 视觉修复并行，不修改共享 smoke 文件。新 CI 待验，用户本机仍需实际检测。P0 仅正式入口、#111 历史、C 可信家谱、整站操作验收；P2 停止。

## 同轮合并 AI 原生历史
#111 f906bd12 完成 Foundation/Business workspace/AI native history browser 后合并 2314fe6；#112 视觉修复已合并 d0467b9。同步 main 2314fe668d6d275ea00171bb38a22c237d15d531，复用 IntelligenceProduct 接入统一 Shell 的“历史与日报”Tab，保留已启用门禁与独立历史深链接。复用原 history browser fixture 增加正式入口历史筛选及 1280/390/320 溢出检查。保留 #112 的共享 smoke、视觉修复和原业务测试。网络与 AI 新联合候选待 CI；家谱可信编辑仍需 C/D。无新增底层扩展。
