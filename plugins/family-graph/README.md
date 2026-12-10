# 亲属关系图谱 · 首版静态插件

独立 ID family.graph（native 0.1.0），无父模块、无依赖其他 LifeOS 插件、无 Kernel 能力请求。使用现有 SDK v1 单 HTML 包、Supervisor 安装/启停/卸载及独立静态来源。现有 CSP 禁止脚本和外部资源，所以首版为可信本机离线生成、只读查看；禁止为此模块降低隔离限制。

## 使用（Node 22.16+）

安装本机 Graphviz（dot）及中文字体 Noto Sans CJK SC；macOS 可用 Homebrew 安装 graphviz，Linux 可用系统包管理器安装 graphviz 和中文字体。安装已核实 MIT 许可证的 relationship.js 固定直接版本：
```sh
npm install --prefix plugins/family-graph --no-save --no-package-lock --ignore-scripts relationship.js@1.2.9
node --experimental-strip-types plugins/family-graph/generate.mjs plugins/family-graph/example.json .lifeos/exports/family-demo.lifeos-plugin
```
在 /plugins 上传生成包、检查、安装、启用并打开独立页面。示例成员均为虚构数据；首次运行库安装需联网，生成过程不请求网络。外部依赖尚未经过本轮真实集成验证；独立 Family graph integration workflow 已新增，实际结果待 CI；直接版本固定，尚无独立完整 lockfile。Graphviz 以本机 dot 子进程渲染 PNG（Eclipse Public License），不把第三方代码嵌入安装包。

真实数据在仓库 .lifeos/ 或其他本机私有目录创建 JSON；以 example.json 为结构模板。focus 是称谓视角 ID。people: id、name、sex（male/female/unknown）、可选 localTitle（以当前 focus 为视角、由家族确认）；links: from、to、kind（parent 是父母指向子女，spouse 无方向）。最多 80 人、160 条边，拒绝孤立引用、重复关系及亲子循环。最多 12 步、每成员 16 条最短路径，候选不合并成虚假唯一结论。unknown 不强行推导；不依据顺序猜年龄；无路径与过深均明确提示。配偶关系不自动推断子女关系。多路径与复杂关系仍须人工复核。

## 数据与安全

生成的包及 HTML 内含姓名和关系，属私有资料。输入 JSON 由用户保存，输出文件权限 0600 且不覆盖；禁止提交个人输入和安装包至公开仓库。快照是派生安装文件，卸载可删除；原始输入和外部导出由用户保管，当前尚无插件业务数据库、备份或删除确认事务。切换中心须修改 focus 并重新核对 localTitle。不要在公网部署。本机工具仅使用固定 dot 参数，无 shell、脚本、外部图片或网络资源。

## 后续

- 校验 relationship.js 实际输出及 Graphviz 中文显示；单独 browser 验收。
- 扩充四川/泸州称谓词典，尤其江阳、龙马潭、纳溪、泸县、古蔺、叙永的资料与实地确认；完善排行和当面称呼。
- 家谱成员编辑、视角切换、搜索、双向关系查询、代际/排行、动态图谱。动态前端需等待隔离运行及数据契约。
- 参考 Family Tree CN 家族辈分谱页面（本轮页面访问失败，未复用源码）：https://johnhuasheng.github.io/family-tree-cn/家族辈分谱.html
- 关系计算：https://github.com/mumuy/relationship （MIT）；图谱布局：https://graphviz.org/docs/layouts/dot/；许可证：https://graphviz.org/license/。

## 第二轮：方言资料候选

首批 13 条词典记录，分泸州地方媒体及合江方言介绍两组。来源链接在报告和 src/dialect.ts 内，资料可信度为待家庭确认；不覆盖 localTitle。只在标准关系已解析且唯一明确路径命中时展示，跨地区同义称谓分别保留。父亲的“老汉儿”等背称单独标记，避免推荐为当面称呼。未加入需要推测排行或亲疏的词条。资料属于公开地方文化介绍，尚待更权威方志及家庭实际核实。

独立 workflow `.github/workflows/family-graph.yml` 安装固定计算库、Graphviz、中文字体，运行模块测试、真实称谓及 PNG 校验、SDK 安装/启用/卸载。未修改 Foundation CI 或根依赖锁。真实浏览器验收另行开展。
