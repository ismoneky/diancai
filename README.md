# 四时三餐

四时有味，三餐有约。用一张照片或一句话，记下和亲友相聚的时光。

三个项目共用一个 Git 仓库。进入对应目录后执行命令，首次使用 npm 时先运行 `npm ci`。Node.js 版本见 [.nvmrc](.nvmrc)。

| 项目 | 打开目录 | 本地开发 |
| --- | --- | --- |
| 微信小程序和 H5 | [miniapp/](miniapp/README.md) | 用 HBuilderX 打开，或运行 `npm run dev:mp-weixin`、`npm run dev:h5` |
| 管理工作台 | [admin/](admin/README.md) | `npm run dev`，访问 [工作台](http://127.0.0.1:5189/admin/) |
| NestJS 后端 | [server/](server/README.md) | `npm run start:dev`，访问 [健康检查](http://127.0.0.1:3211/healthz) |

单机小程序可直接体验。H5 和工作台联调时先启动后端。数据库、图片和备份在 `server/data/`。发布脚本位于 [server/deploy.sh](server/deploy.sh)。

[使用指南](miniapp/docs/guide.md) · [测试环境、正式环境与备份](server/docs/self-hosting.md)
