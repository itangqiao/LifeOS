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

## 第三轮：本地双向查询与视角

可选 birthYear（整数 1–9999）用于共享父母路径中的长幼比较；年份相同或缺失保留长幼候选，不根据数组位置猜测。配偶边不建立亲子身份，父母的配偶、配偶的子女等路径只保留明确关系链，标准称谓待确认。当前不区分同父异母等亲属类型、具体排行序号、收养或继亲。

```sh
node --experimental-strip-types plugins/family-graph/query.mjs plugins/family-graph/example.json ego father
node --experimental-strip-types plugins/family-graph/generate.mjs plugins/family-graph/example.json .lifeos/exports/father-view.lifeos-plugin --focus father
```

查询输出双向路径与候选 JSON，可能包含私人信息，仅在私有本机使用。改变视角时清除派生视图中的原视角 localTitle，原始 JSON 不修改。生成新快照仍需通过现有插件管理安装；正式原地更新或动态切换 UI 待插件引擎支持。上一轮 8 项模块测试、真实关系库和 PNG 生成通过；独立 CI 的启用断言使用了错误的 ID 字段，本轮改为 manifest.id 并增加停用、重装及视角验证，最新 CI 待确认。

## 第四轮：显式亲属类型与已记录排行

parent 边可选 parentType: biological / adoptive / step / unspecified。旧数据缺省仍为亲子（类型未确认），不会自动提升为生亲。养亲和继亲的直接称谓由明确边产生；涉及此类边的多跳路径保留待确认，避免关系库把它们自动归为生亲。配偶边不接受 parentType。

siblingEvidence 按两方各有两个明确生亲父母且共享父母数量区分 full / half；仅有共享父母证据为 shared，未建立证据为 unconfirmed。它是单独的证据接口，不把传统标准称谓强行改成半血缘标签。recordedSiblingGroups 按明确生亲父母分组，仅在记录中的每位子女出生年份互异且已知时计算组内顺序；未记录家庭成员及家庭排行不可推断。报告新增明确关系表及原生 details 可折叠排行，兼容现有无脚本 CSP。

独立 Chromium 测试新增桌面/手机视口、实际静态 origin PNG 加载、折叠排行、横向溢出、无额外 HTTP 请求及停用/启用访问；不修改共享浏览器测试或根 lockfile。测试结果以最新 CI 为准，非人工像素审查。

## 第五轮：私有档案与多视角称谓

输入支持原 JSON 与 version 1 私有档案（format: lifeos.family, version: 1, family）。titles 以 from/to/title 存储方向明确的家庭称谓；旧 localTitle 迁移到原 focus 对应方向，切换视角时仅投影当前方向，切回仍可恢复原称谓。上限 640 条；重复、冲突、自身及悬空引用拒绝。档案序列化去除派生 localTitle。

```sh
node --experimental-strip-types plugins/family-graph/edit.mjs export plugins/family-graph/example.json .lifeos/family-base.json
node --experimental-strip-types plugins/family-graph/edit.mjs edit .lifeos/family-base.json .lifeos/family-next.json plugins/family-graph/example-edits.json
node --experimental-strip-types plugins/family-graph/query.mjs .lifeos/family-next.json father ego
```

支持 add-person、update-person（完整替换成员字段，ID 固定）、remove-person、add-link、remove-link、set-title、remove-title、set-focus；批次 1–80 项按顺序验证。先明确删除关联边和称谓、切换中心再删除成员；不级联猜测或删除关联。任何失败均不写输出。私有文件只允许新建，0600 权限，同目录临时文件完整写入后独占发布；禁止覆盖旧档案，输入拒绝最终符号链接和超限文件。请在可信私有目录操作；不提供目录级权限管理、加密备份、跨进程编辑锁、断电持久化或正式数据库。导出的 JSON 含全部个人关系，严禁公开。生成包及查询均兼容档案格式；正式动态前端待窗口 D 的安全运行与数据契约。

## 第六轮：备份恢复与双向查询面板

备份封装包含版本、创建时间、规范档案 base64 与 SHA-256，用于发现意外损坏。**仍为明文，校验值不是签名或加密**，持有文件的操作者可重算摘要。恢复完整校验后独占创建新档案，不覆盖当前版本。备份与恢复限可信私有目录，备份上限 256 KiB；不承诺断电持久化。
```sh
node --experimental-strip-types plugins/family-graph/backup.mjs create .lifeos/family-base.json .lifeos/family-backup.json
node --experimental-strip-types plugins/family-graph/backup.mjs verify .lifeos/family-backup.json
node --experimental-strip-types plugins/family-graph/backup.mjs restore .lifeos/family-backup.json .lifeos/family-restored.json
```
图谱快照新增原生 details 双向查询：预计算当前中心与各成员之间的双向路径、标准及家庭称谓，其他任意两人仍使用本地 CLI。禁止脚本与外部请求，暂无动态选择器及编辑。生成的插件包也使用独占原子发布。

词典扩至 29 条（23 条现代资料候选、6 条历史记录），增补合江方言常用姻亲称谓以及《民国合江县志》方言篇。历史词条仅供查阅，不参与现代自动匹配；现当代实际使用仍需家庭确认。仍未覆盖泸州全部区县。

## 第七轮：口令加密备份与四个静态标签页

新入口 encrypted-backup.mjs 支持 create / verify / restore，保留旧明文 backup.mjs。Node 内置 crypto：固定 scrypt N=65536,r=8,p=1、随机 16 字节 salt、AES-256-GCM、随机 12 字节 nonce、16 字节认证 tag；版本、算法、salt、nonce 参与认证。固定 KDF 参数拒绝任意资源消耗请求。时间和家谱明文均在认证密文内。口令只从有界 stdin 读取（16–1024 UTF-8 字节），不使用 argv/env，恢复验证成功才独占写出新档案。下列为 Bash 使用例，须在可信本机终端运行：
```bash
read -rs -p 'Backup passphrase: ' pass; printf '\n'
printf '%s\n' "$pass" | node --experimental-strip-types plugins/family-graph/encrypted-backup.mjs create .lifeos/family-base.json .lifeos/family-encrypted.json
unset pass
```
verify 和 restore 使用相同方式输入口令；restore 额外指定新的输出档案路径。建议使用密码管理器生成并保管长随机口令；丢失口令无法恢复。不要把口令直接写到命令历史、环境变量或脚本。仅备份封装加密，原始 JSON、恢复档案及插件快照仍是明文。无独立密码学审计；Node/OS 可能保留内存、交换区或崩溃转储，缓冲区尽力清理不等于保证。

静态页面分为家谱图谱、成员与关系、双向查询、方言词典四个 CSS 原生 radio 标签页，图谱支持适应宽度/原始尺寸，成员资料可展开查看直接关系与方向称谓。成员编辑仍通过 edit.mjs，未申请脚本或网络权限。新增真实 Chromium 切换/折叠测试，当前 CI 待验收。

## 第八轮：静态版收敛验收

新增 80 位虚构成员、160 条明确关系、四代家谱真实 Graphviz 与关系库压力 fixture。专用 CI 记录生成包大小及 PNG 像素，并限定生成 60 秒；具体结果待 CI。最大输入边数不保证所有拓扑均可在 Graphviz 10 秒、PNG 1.3 MB、SDK 单文件 2 MiB 上限内生成；失败时保留原档案，可缩小家谱范围。关系计算缓存限单次生成、4096 键，候选总数 100，最短路径 16 条、12 步，超限保留歧义。新增键盘标签切换、可聚焦滚动区，修正视角验收仅检查当前称谓表；成员资料仍展示明确归属的其他视角称谓。

静态 0.1.0 发布候选：支持只读隔离页面、离线 CLI 资料编辑/查询/生成、明文或加密备份，尚不提供浏览器写入、动态拖拽、在线数据库。禁止将真实档案、快照或口令提交至仓库；测试仅使用虚构数据。专用 workflow 覆盖 Kernel supervisor 变更，合并后继续回归。交付状态以最新 PR CI 与集成窗口批准为准。
