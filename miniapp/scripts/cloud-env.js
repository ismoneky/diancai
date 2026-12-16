// Keep the AppID in the generated WeChat project, never in the application bundle.
const fs = require('node:fs')
if (fs.existsSync('.env.local')) process.loadEnvFile('.env.local')
if (require.main === module) {
  if (!process.env.WX_APPID || process.env.WX_APPID==='touristappid' || !process.env.VITE_CLOUD_ENV) {
    console.error('云开发构建需要 WX_APPID 和 VITE_CLOUD_ENV，请填写 miniapp/.env.local。')
    process.exitCode=1
  }
}
