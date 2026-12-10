# LifeOS

AI 驱动的个人插件化应用平台。以 1Panel 的管理界面与应用生命周期为主要设计参考，面向个人信息获取、专业工具和长期生活管理。

## 状态

立项完成，正式工程初始化中。现阶段仓库尚未包含可运行应用；先前的独立原型仍待导入、审查及构建验证。

## 开发入口

- [AGENTS.md](AGENTS.md)：开发约束
- [产品设计](docs/PRODUCT.md)
- [技术架构](docs/ARCHITECTURE.md)
- [插件规范](docs/PLUGIN_SPEC.md)
- [环境搭建](docs/SETUP.md)
- [实现状态](docs/IMPLEMENTATION.md)
- [版本历史](CHANGELOG.md)
- [路线图](ROADMAP.md)

## 技术方向

Next.js App Router + TypeScript；shadcn/ui + Tailwind CSS；PostgreSQL + Drizzle；pnpm workspace。基座稳定，业务插件独立开发，成熟工具优先复用。

## 隐私与许可

仓库公开用于协作及 CI；个人数据、密钥、诊断记录、运行时文件和备份必须保留在私有环境。项目许可证待确定；复用第三方代码须先检查许可义务。
