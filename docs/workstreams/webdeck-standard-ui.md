# WebDeck 标准插件 UI 迁移 · 工作流 B

2026-12-12，固定 #134 ec230a0。实际将 App.tsx、image-upload.ts、style.css 移至 plugins/webdeck/ui，删除旧源码副本；旧 services/webdeck-ui 仅保留临时构建、浏览器测试与冻结依赖适配器。App 业务与 CSS 字节保持原样（仅调整相对导入），esbuild 显式绑定原锁内 React/dnd-kit，TypeScript 同样解析隔离依赖；根 tsconfig 暂排除尚未并入主锁的 UI。保留现有认证、PG、导入导出及安全隔离。

这是目录与源码归属迁移，尚未完成 Next 原生挂载、CSS 作用域改造、根依赖锁合并或移除独立产物。Core 必须协调根依赖，先安全完成宿主认证/API，再原生挂载并删除临时适配器。未执行本机构建，当前 Linux 容器 GitHub DNS 不通且无 pnpm；实际 CI 待验。P0: 联合 #134、#130/#132/#133 验收构建、双会话与拖拽、导入导出、生命周期，再进行下一切片。禁止新增功能，P1/P2 暂停。
