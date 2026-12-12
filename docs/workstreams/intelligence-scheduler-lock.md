# Worker 依赖锁交接（I-28）

#83 2dd7c4d 已合并8fb6e17，#85 已合并9e14eac；#84 实际独立专项48633705021/基础48633704771 通过，证据保留，不重复适配。此增量基于 #86 a283bca，仅固定其既有部署依赖和 CI 安装方式；#87 独立日报业务保持。

#86 workflow 48716886370 job149753493644 的依赖解析、npm ci、npm audit 已成功，日志 found 0 vulnerabilities；生命周期 step 失败，独立 D 窗口须修复。下载 artifact 16487957675，ZIP SHA256 7d40d6c5d74abac237f5fbd89290cfd39a5e4d48def0f8271905007fd1689f9f 与 GitHub 元数据一致。其 24 个依赖包与 #83 main artifact 16450102653 逐条一致。提交锁与 #86 实际 artifact JSON 的排序规范化内容校验一致（7919字符，FNV-1a64 6eeb8ea1639a72e5）。MIT 19、Apache-2.0 2、ISC 2、MIT OR CC0-1.0 1；许可证元数据检查不代表完整第三方 NOTICE/分发义务审查。固定 pg-boss 12.41.0，pg 8.23.1 传递依赖。CI 仅复制已提交 lock、npm ci --ignore-scripts、审计及许可/来源/完整性门禁，停止每次重新解析。根 pnpm lock 不变。

P0：#86 实际 Worker 生命周期失败由原 D 分支处理；合并此独立补丁前重新检查其 head、CI 及冲突。冻结 CI 待实际结果。P1：#87 已开始 gated daily-task 复用，保留单一队列和 authority；完整日报归档/入箱须另行明确授权。未部署，未改实际用户授权、数据库或生产数据。禁止合并先前独立重复 Worker 实验分支；只采用 D 现有 Unix socket 部署实现。
