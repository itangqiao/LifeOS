# 插件物理边界（P0，优先于旧横向分层）

每个独立业务插件拥有唯一源码根目录 `plugins/<plugin>/`。沿用现有 pnpm Workspace；新增/迁移插件必须提供唯一 package.json、明确公开入口、Manifest（可位于现有 host-package/）、专属 UI/API 处理器、服务、任务、测试、夹具及专项文档。仅按需创建目录。公共 Shell、SDK、Kernel、Supervisor、CI 与项目级索引共享。

宿主只能通过明确公开入口与受信注册/路由适配调用插件；禁止新增插件业务逻辑、样式或测试夹具到全局目录，禁止跨插件私有导入。允许既有固定 URL 的最薄转接以及共享的生命周期权限与归属检查，记录迁移例外并逐步收敛。每次迁移保持原 URL、插件 ID、manifest 版本、资源键、数据路径、认证、二次确认、备份及 CI 断言。不得以重命名为由清除数据。

源码归属、构建产物和运行期安装是三个独立验收层级。已有静态 marker 包与 Next 原生编译代码只能证明 marker 生命周期和有效启用访问控制；尚不能证明原生代码的物理卸载。完整独立运行产物、注册、取消任务及保留数据重装须实际验证，未通过保持 Draft。

知识精读为首个迁移试点。现有根 CI 通过 tests/plugin-owned.test.ts 发现显式 opt-in 的插件测试并检查试点越界；保留三条兼容 API 转接、宿主公开 UI 接入、原 Supervisor 受信资源检查和共享浏览器 runner。其他插件按实际依赖逐批迁移，禁止扩大遗留例外。

## 受信 UI 和运行产物

- 插件目录拥有构建脚本、界面和任务实现。宿主 `src/builtin-ui/` 只负责受信资产策略、挂载、交付及兼容入口；不承载阅读业务逻辑。新增插件不得在工作区静态导入业务组件。迁移时同步移除旧 AST 例外；受信策略中的固定身份须准确登记，禁止放宽目录规则或批量重建基线。
- 同一安装预览绑定 marker、运行包和界面摘要。构建产物与安装副本分开：物理卸载移除安装副本，默认不删除历史和同版本重装所需的发行源。业务数据清除仍需独立的二次确认。
- 验收分别覆盖无插件源码和无宿主依赖的安装镜像、独立 Worker、已启用界面、停用与卸载、历史重装、旧安装待保存恢复以及损坏产物拒绝。无源码安装测试不等于整个 Next 应用能脱离编译时 API 适配运行；Worker 与 UI 的固定摘要也不等于数字签名。

---

# LifeOS 源码目录标准

**先找入口，再找业务归属，最后找文件职责。** Next.js 的 `app/` 是 URL 的目录，不再造 `pages/` 或 `routes/`。框架允许就近放实现，但 LifeOS 选择让 `app/` 保持为入口层：按路由找到页面或 HTTP handler，按领域找到实现。根 `app/` 已和宿主运行器、包布局集成，不为统一外观移到 `src/app`。

| 要找什么 | 去哪里 |
| --- | --- |
| 页面 URL、布局、导航入口 | `app/**/page.tsx`、`app/**/layout.tsx` |
| HTTP URL、服务器入口及授权 | `app/api/**/route.ts`，通用 HTTP 校验见 `src/server/http/`，插件运行时实现调用 `src/supervisor/` |
| 应用通用外壳、导航 | `src/shell/components/`，仅与外壳相关的 hooks 放 `src/shell/hooks/` |
| 真正跨业务的基础组件 | `src/components/`，不依赖特定业务或服务器实现 |
| 某个领域的宿主 UI | `src/features/<domain>/components/`，CSS Module 可与组件相邻 |
| 业务专属 React hook、浏览器请求、纯规则 | 同领域下 `hooks/use-*.ts`、`api/`、`model/`；仅有跨组件的业务状态才建 `store/`，局部状态保留在组件 |
| 插件自身的契约、实现、运行资源 | `plugins/<plugin>/`；SDK 在 `packages/plugin-sdk/`，核心模块引擎在 `src/modules/`，规划目录文件适配在 `src/modules/persistence/` |
| 数据访问、插件协调、安全和运行时权限 | `src/supervisor/`，不移入客户端组件 |
| 测试、运维入口、源工作 | `tests/`、`scripts/`、`docs/workstreams/`；运维命令留在 `scripts/`，新浏览器测试按领域归至 `tests/browser/`；现有路径由对应 CI 逐批迁移。用户数据、秘密和运行产物不进 Git |

例如：`app/page.tsx` → `src/features/home/components/workbench.tsx` → 仪表盘；便签、本地待办持久化在 `home/hooks/use-home-dashboard-storage.ts`，天气请求在 `home/api/weather.ts`，日期及持久化数据校验在 `home/model/dashboard.ts`。不创空目录、万能 `utils` 或没有复用价值的全局 store。

插件管理页面、应用导航、安装引导、任务和审计视图归入 `src/features/plugin-management/components/`，同域请求和状态分别从 `api/` 和 `hooks/` 导入。公共 UI 直接引用 `src/components/product-ui.tsx`，宿主外壳直接引用 `src/shell/components/product-shell.tsx`。

根 `components/` 已退役，目录测试拒绝在此新增受版本控制的文件。家谱、网络诊断、情报和 WebDeck 的业务视图与样式由各自的 `plugins/<plugin>/ui/` 管理。宿主通过各自的 `ui/index.ts` 引用视图。宿主负责启用状态、导航和 WebDeck 地址检查，插件 UI 不得导入宿主内部实现。WebDeck 的状态类型放在 `plugins/webdeck/core/service-contract.ts`。根 `.gitignore` 已覆盖各层 `.DS_Store`，目录测试阻止它进入 Git index；Finder 仍可能本地生成该文件。

`pnpm test` 会验证 App Router 目录、业务特性分层、共享 UI 边界、遗留清单和 Finder 元数据；业务 CI 的路径过滤包含新目录。移动现有代码时须同时核对 URL、权限、测试/CI 路径以及部署脚本，不能只检查 import 通过。

参考：[Next.js App Router 项目结构](https://nextjs.org/docs/app/getting-started/project-structure)、[React 自定义 Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks)。
