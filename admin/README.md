# 四时三餐管理后台

Vue 3、Element Plus 和 Vite。入口为 [src/main.ts](src/main.ts)，工作台请求与状态在 [src/state.ts](src/state.ts)。保留仓库内与 admin 同级的 `shared/` 字体资源。

在当前目录执行 `npm ci` 和 `npm run dev`，访问 [本机工作台](http://127.0.0.1:5189/admin/)。接口、图片和静态资源默认代理到本机 3211 端口，需要先启动 NestJS 服务。需要改代理地址时可参照 [.env.example](.env.example) 新建 `.env.local`。

`npm run build` 先检查 TypeScript，再输出 `dist/`。仓库根目录执行 `npm run package:server` 时会将后台产物一起放入服务端包。微信小程序单独编译。
