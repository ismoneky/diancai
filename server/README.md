# 四时三餐后端

NestJS + TypeScript，使用 Express 适配器和 Node.js 内置 SQLite。使用仓库 `.nvmrc` 指定的 Node.js。保留同级 `shared/`，运行后端无需安装小程序或后台前端的依赖。

## 在 server 目录启动

```sh
npm ci
npm test
npm start
```

`npm start` 会先编译，随后启动仅用于本机的预览，默认监听 127.0.0.1 的 3211 端口。预览使用本机身份并开放演示管理权限，请勿转发至公网。要在同一地址查看后台和 H5，可先在仓库根目录执行 `npm run build`。

## 按业务查找

| 要修改的内容 | 入口 |
| --- | --- |
| 启动、配置、依赖注入 | [main.ts](src/main.ts)、[app.module.ts](src/app.module.ts)、[环境配置](src/common/config.ts) |
| 微信登录、扫码登录、会话校验 | [auth](src/modules/auth/) |
| 用户状态、平台账号 | [user](src/modules/user/) |
| 小程序 /api/sishi | [kitchen](src/modules/kitchen/) |
| 管理后台 /api/admin | [admin](src/modules/admin/) |
| 菜谱管理和封面 | [recipe](src/modules/recipe/)、[gathering](src/modules/gathering/) |
| 日记照片地址、上传与文件访问 | [diary](src/modules/diary/)、[upload](src/modules/upload/) |
| 数据库事务、备份 | [database.service.ts](src/common/database.service.ts)、[backup.ts](src/backup.ts) |

小程序和工作台沿用原有请求格式。NestJS 控制器接收请求，守卫校验用户身份，服务通过 [domain.ts](src/common/domain.ts) 调用共享规则。单机版、旧云函数和自建服务共用下面的业务逻辑。

- [厨房与成员](../shared/domain/actions.js)、[可见范围](../shared/domain/model.js)
- [小聚与点菜](../shared/domain/gathering.js)、[来宾审批](../shared/domain/guests.js)
- [日记读写](../shared/domain/diary.js)、[照片保存与清理](../shared/domain/service.js)
- [采购单](../shared/domain/shopping.js)、[菜谱检索](../shared/domain/search.js)

## 数据与部署

默认本机数据仍在仓库下的 `data/`，正式模式默认使用 `data/production/`。相对 DATA_DIR 从仓库或解压目录计算。生产环境建议设置绝对路径，独立于应用版本保留数据库、照片、封面和快照。

在仓库根目录运行 `npm run backup` 时，选库规则与正式服务一致。先核对日志中的备份源目录。若要备份本机预览库，在未指定其他 `DATA_DIR` 和生产模式的情况下，构建后执行 `npm --prefix server run backup -- --local`。配置的 `DATA_DIR` 始终优先。

在仓库根目录执行 `npm run package:server`，得到 `dist/sishi-server.tar.gz`。正式包内的 NestJS 入口是 `server/dist/main.js`，后台文件在 `public/admin/`，公共图片位于 `public/static/`。正式包只需要安装生产依赖，安装步骤见[部署指南](../docs/self-hosting.md)。源码目录的正式入口为 `npm run start:prod`，应先执行 `npm run build`。AppSecret 只放在服务端。
