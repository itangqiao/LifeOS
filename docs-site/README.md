# LifeOS 独立文档站

首轮候选：FumaPress 1.6.0 / Fumadocs 16.16.2（参考 RustFS 同版本），独立 Node 24 与 npm 依赖，默认仅本机访问。源文件清单见 scripts/sync.mjs，构建只生成 content/；原文档仍在仓库原位置。首轮只发布核心资料，不自动包含内部交接记录、运行日志、私有数据或未列入清单的文件。

## 本地验证

锁文件候选由 Docs site CI 生成并需复核后提交；提交前仅用于试验，正式部署必须使用固定锁文件。

```sh
cd docs-site
npm ci --workspaces=false
npm run build
npm start
```

打开 http://127.0.0.1:3101。修改原 Markdown 后重新构建。桌面验收：主页、侧栏文档、搜索；截图由 CI 归档。现阶段尚未完成 CI、锁文件、截图或 Mac 实机验收。当前执行环境 npm registry DNS EAI_AGAIN，CI 首次解析候选后才可冻结依赖。

## 容器部署（锁文件验收后）

```sh
npm run sync
docker build -t lifeos-docs:local .
docker run --rm -p 127.0.0.1:3101:80 lifeos-docs:local
```

1Panel 可将同一静态产物 dist/public 部署为独立站点，默认保留私有访问边界；无需业务数据库、业务 API 或迁移。首次候选不进行公网部署。
