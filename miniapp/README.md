# 四时三餐小程序

在 HBuilderX 打开当前 `miniapp/` 目录。保留仓库中与它同级的 `shared/`，其中包含公共字体、单机业务规则和演示数据。

把 `.env.example` 复制为 `.env.local`，已有配置可继续使用。填写 WX_APPID，留空 VITE_API_ORIGIN 和 VITE_CLOUD_ENV 即为单机体验。自建服务模式填写 HTTPS 地址并清空云环境。切换后重新编译，单机数据不会自动迁移。

也可以在当前目录执行 `npm ci`，再执行 `npm run build:mp-weixin`。微信开发者工具导入 `dist/build/mp-weixin/`。HBuilderX 的发行目录是 `unpackage/dist/build/mp-weixin/`。

浏览器调试先在仓库根目录执行 `npm start`，再在当前目录执行 `npm run dev:h5`。开发代理默认连接本机 3211 端口。
