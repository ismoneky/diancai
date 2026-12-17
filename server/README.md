# 四时三餐后端

[NestJS](https://docs.nestjs.com/cli/usages) + TypeScript，使用 Express 适配器和 Node.js 内置 SQLite。后端有独立的依赖、编译配置和测试。仅开发 API 时，单独使用本目录即可。Node.js 使用 22.20.0，最低版本 22.16.0。

## 在 server 目录启动

```sh
npm ci
npm run start:dev
```

开发时修改代码会自动重启。访问 [健康检查](http://127.0.0.1:3211/healthz) 可确认 API 和 SQLite 正常。`npm start` 用于普通启动，`npm test` 运行后端测试，`npm run build` 编译到 `dist/`。本地启动无需微信凭据，仅监听回环地址，默认启用演示身份，禁止转发到公网。

前端可选。分别在 `admin/` 和 `miniapp/` 编译工作台与 H5 后，服务也能在 3211 端口提供 `/admin/` 和 `/`。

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

- [厨房与成员](src/domain/actions.js)、[可见范围](src/domain/model.js)
- [小聚与点菜](src/domain/gathering.js)、[来宾审批](src/domain/guests.js)
- [日记读写](src/domain/diary.js)、[照片保存与清理](src/domain/service.js)
- [采购单](src/domain/shopping.js)、[菜谱检索](src/domain/search.js)

## 微信身份和邀请

联网版在 `POST /api/session` 用微信登录凭证换取身份。服务端在一次事务里找到或创建账号、绑定微信身份、签发登录令牌。重复登录会沿用同一个用户 ID。扫码登录工作台沿用该账号的权限。

| 表 | 内容 |
| --- | --- |
| `users` | 内部用户 ID、自定义昵称、头像、口味、账号状态和最近登录时间 |
| `wechat_identities` | AppID 和 OpenID 的唯一组合、对应用户 ID、微信返回的可选 UnionID 和用户主动填写的资料 |
| `kitchens`、`kitchen_members` | 厨房、创建人、成员身份与状态。邀请码可被转发，`invited_by` 只记录已知的签发人 |
| `gathering_members` | 每场小聚的申请、审批结果和出席回复 |

登录和预览邀请都不会把用户加入厨房。确认时再次核验邀请，首次资料与加入厨房或提交赴约申请一起保存。单场来宾需发起人批准才可看地址，批准不会授予厨房成员权限。小程序和管理后台均通过内部用户 ID 关联数据，接口不返回 OpenID 和 UnionID。

## 数据与部署

本机默认数据目录为当前项目下的 `data/`，非容器正式模式默认为 `data/production/`，相对路径从后端项目目录计算。设置 `DATA_DIR` 可覆盖默认目录。切勿提交数据库、照片或 `.env`。

Docker 使用独立的可写挂载和绝对路径 `DATA_DIR`。测试容器设置 `APP_ENV=test`，正式容器设置 `APP_ENV=production`。两边都使用 `NODE_ENV=production`。首次对空目录执行 `./deploy.sh test --init` 或 `./deploy.sh prod --init`，以后更新去掉 `--init`。常驻服务只打开已有库，启动时[核对挂载和环境](src/common/storage.ts)。找不到原库时应核对目录和备份。

升级旧库前先保留一份完整快照。首次启动会[自动迁移](src/common/relations.ts)到 SQLite 结构版本 2，保留用户 ID 和已有关系。旧账号在下次微信登录时补齐绑定，旧的电脑会话需重新扫码。数据库及备份包含微信标识和个人资料，请限制访问权限。

- 先运行 `npm run build`。使用 `npm run backup -- --local` 备份本地预览库，`npm run backup` 默认按正式环境选库。执行前核对 `DATA_DIR`。
- 用 `npm run start:prod` 运行已编译的正式服务，需在服务端配置微信凭据。参照 [.env.example](.env.example)。`NODE_ENV=production` 会禁用本地演示身份。
- 发布时在完整仓库内操作。先在 `admin/` 安装依赖，然后在 `server/` 执行 `npm run package:server`。它会编译后端和管理工作台，收集小程序公共图片，生成 `release/sishi-server.tar.gz`。包内入口仍是 `server/dist/main.js`。
- 在 `server/` 执行 `./deploy.sh --check` 做本机检查。用 `./deploy.sh test` 或 `./deploy.sh prod` 分别发布。服务器前置配置和回滚见[部署指南](docs/self-hosting.md)。
