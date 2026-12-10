# 动态家谱开发原型（仅开发验收）

静态版 family.graph 已作为 SDK v1 插件交付。默认模式用于虚构资料交互演示。新增显式本机档案编辑模式，供可信单用户桌面使用；仍未接入 LifeOS 动态宿主。禁止绑定公网或反向代理暴露。

## 运行
在仓库根目录，Node 22、Graphviz 安装后执行：
```sh
npm install --prefix plugins/family-graph --no-save --no-package-lock --ignore-scripts relationship.js@1.2.9
node --experimental-strip-types plugins/family-graph/prototype.mjs
```
访问终端打印的随机 loopback URL。仅加载固定 example.json；编辑历史仅存在进程内，退出即丢弃。没有导入真实资料、数据库、网络服务或正式插件权限。

## 验收范围
- Graphviz 匿名几何布局、32 项 LRU、搜索/视角/深度、路径高亮、拖拽/缩放和节点快捷操作。
- 双向称谓与共同生亲证据；八类编辑、预检确认、20 步撤销重做、单调 revision。
- 六类非破坏性资料质量提示、已记录子女排行、词典按地域与历史范围搜索，来源显示为文本，不发出第三方请求。
- 第十四轮合并基线专项 CI 48599641488：42 项、80 人 160 边冷布局 19 ms、20 次暖查询合计 23 ms；为 CI 服务端计算时间，不含浏览器及网络。第十五轮新增测试和验收待确认。
- 安全边界为随机进程 token、精确 Host/Origin、限体、CSP、仅本机和虚构数据；并非正式用户鉴权、资源隔离或安全审计。

## 词典复核
2026-12-11（第十六轮实际联网复核）读取大泸州网转载（2016-02-09，https://read01.com/M7d6d.html）、合江方言介绍转载（2021-12-17，https://www.sohu.com/a/509164472_121119017）及《民国合江县志》方言篇（https://www.shidianguji.com/book/7502600436436697128/chapter/1lhqcotk488au）。新增 4 条泸州姻亲背称和 4 条合江历史记录；现代资料和历史用途分开，合计 37 条候选。转载年代不等于当代普遍使用，具体家庭及各区县用法仍须实地确认。

## 正式接入门槛
由 D 提供独立动态来源、能力授权、插件专属资源、事务 CAS、启停写入门、卸载默认保留和明确清除。禁止降低已交付静态 CSP；仅在正式契约明确后接入真实档案。

### 模块资源端口（提案，未接入宿主）
resource-port.ts 将已校验档案与宿主存储解耦：读取单个已绑定资源、预检候选摘要、提交时重算、以宿主提供的不可复用版本执行原子 compareAndSwap。候选摘要只用于一致性检查，不代表用户授权或可信预检凭证。端口不接受客户端路径或资源 ID；真正的认证、资源绑定、启停门和 CAS 必须由宿主在同一授权事务中实现。当前仅有内存测试替身，无数据库、实际写入端口或生产入口。

### 资源端口安全补强 C-17
候选摘要绑定资源 ID、安装实例、宿主版本与规范档案摘要（非认证凭证），防止跨资源/重装/版本误用。宿主读取必须返回规范 v1 档案，拒绝历史原始 JSON、非规范字段和非法 UTF-8；迁移仍由已有显式离线工具处理。CAS 抛错、返回未知状态或无效新版本时报告 outcome-unknown，必须重新读取权威状态，禁止自动重试或声称未写入。宿主应在同一事务内复核绑定、授权、启停和版本；该端口不能证明宿主真实执行这些约束。无生产接入。

## 核心使用：本机新建、编辑、保存、继续编辑

先按上文安装 relationship.js 与 Graphviz。在可信单用户电脑上执行：
```sh
mkdir -p "$HOME/.lifeos/family"
chmod 700 "$HOME/.lifeos/family"
node --experimental-strip-types plugins/family-graph/prototype.mjs --local-new --save-dir "$HOME/.lifeos/family"
```
打开终端 URL，初始只有“我”。通过成员编辑新增亲属、建立关系、确认修改；点击“保存新版本”将规范档案写入指定私有目录（0600、随机文件名、独占创建）。原档案和旧版本保留。关闭进程前先保存；重新打开时将实际保存的文件名填入：
```sh
node --experimental-strip-types plugins/family-graph/prototype.mjs --local-archive "$HOME/.lifeos/family/实际保存文件.json" --save-dir "$HOME/.lifeos/family"
```
此模式依赖可信本机用户与目录；不防本机其他恶意进程，禁止共享电脑、公网或反向代理。文件明文，禁止提交仓库；已有加密备份 CLI 可用于备份。浏览器无法选择任意服务端路径；启动参数由本机操作者指定。没有数据库或生产插件授权，不改变静态插件 CSP。静态插件仍可通过 generate.mjs 从保存档案生成并安装。
