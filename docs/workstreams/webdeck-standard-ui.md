# WebDeck 标准插件 UI 迁移 · 工作流 B

2026-12-12，固定 #134 ec230a0。实际将 App.tsx、image-upload.ts、style.css 移至 plugins/webdeck/ui，删除旧源码副本；旧 services/webdeck-ui 仅保留临时构建、浏览器测试与冻结依赖适配器。App 业务与 CSS 字节保持原样（仅调整相对导入），esbuild 显式绑定原锁内 React/dnd-kit，TypeScript 同样解析隔离依赖；根 tsconfig 暂排除尚未并入主锁的 UI。保留现有认证、PG、导入导出及安全隔离。

这是目录与源码归属迁移，尚未完成 Next 原生挂载、CSS 作用域改造、根依赖锁合并或移除独立产物。Core 必须协调根依赖，先安全完成宿主认证/API，再原生挂载并删除临时适配器。未执行本机构建，当前 Linux 容器 GitHub DNS 不通且无 pnpm；实际 CI 待验。P0: 联合 #134、#130/#132/#133 验收构建、双会话与拖拽、导入导出、生命周期，再进行下一切片。禁止新增功能，P1/P2 暂停。

## 第二轮：主工程构建准备
- 基于已锁定 npm integrity 引入原 dnd-kit 版本到根 pnpm 锁，复用主 React 19.3.1；根 tsconfig 开始检查插件 UI。锁为根据原锁元数据迁移候选，必须由 pnpm --frozen-lockfile 实际验证。
- CSS 以 .webdeck-ui-root 作用域包裹；隔离 fixture 和 Next 原生组件共用 UI。固定 host auth path /api/webdeck/auth 和 license 路径，未开放 API、未把原生入口挂到生产页面；等 C 的认证等价验证后再切换，禁止明文或无身份调用。当前独立构建仅用于兼容与真实回归，未删除。

- 2026-12-12 复核：该精确候选未返回 CI runs，补记本轮验证门禁并触发分支检查；#131 已合并，#130—#133 更新中的最新安装/预检改动由独立集成候选保留，禁止提前合并。
