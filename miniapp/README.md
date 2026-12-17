# 四时三餐小程序

在 HBuilderX 打开当前 `miniapp/` 目录。单机版和旧云函数在构建时复用 [server/src/domain](../server/src/domain/) 的业务规则。保留同级 `server/` 源码即可，无需启动或安装 NestJS。

把 `.env.example` 复制为 `.env.local`，已有配置可继续使用。填写 WX_APPID，清空 VITE_CLOUD_ENV。单机数据不会自动迁移。

- **单机体验**　留空两个接口地址，用 HBuilderX 或 `npm run build:mp-weixin` 编译。
- **联网体验和正式发布**　用 HBuilderX 时，将 [`.env.hosted` 中的两个地址](.env.hosted)一起填入 `.env.local`，重启编译。使用命令行时执行 `npm run build:prod`，自动读取 `.env.hosted`。需要覆盖默认域名时，在 `.env.hosted.local` 中填写两个地址。

同一份联网包在微信开发版、体验版访问测试服务，在正式版访问正式服务。登录令牌、厨房和离线缓存按服务地址区分。测试端连接失败不会转到正式端。

## 邀请与资料

联网版从分享链接进入时会先登录，登录失败可在原页面重试。厨房邀请先显示厨房名，确认后才加入。也可在首页或切换厨房时粘贴厨房邀请码或链接。单场请柬只申请参加这次小聚，发起人同意后才显示详细地点。

首次确认时可选择微信头像或插画，昵称可用微信建议或手填。另填自定义称呼时会优先显示该称呼。各厨房共用同一份资料，可点头像修改。微信登录不会自动读取头像或昵称。

## 本地编译与调试

也可以在当前目录执行 `npm ci`，再执行 `npm run build:mp-weixin`。微信开发者工具导入 `dist/build/mp-weixin/`。HBuilderX 的发行目录是 `unpackage/dist/build/mp-weixin/`。

浏览器调试先在 `server/`执行 `npm start`，再在当前目录执行 `npm run dev:h5`。开发代理默认连接本机 3211 端口。

[使用指南和界面预览](docs/guide.md) · [联网发布](../server/docs/self-hosting.md)
