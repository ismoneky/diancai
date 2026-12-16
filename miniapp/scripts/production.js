const { loadEnv } = require('vite')
const env=loadEnv('production',process.cwd(),['WX_APPID','VITE_'])
if (!env.WX_APPID || env.WX_APPID==='touristappid' || !env.VITE_API_ORIGIN || env.VITE_CLOUD_ENV) {
  console.error('请在 miniapp/.env.local 填写 WX_APPID、VITE_API_ORIGIN 并清空 VITE_CLOUD_ENV')
  process.exitCode=1
}
