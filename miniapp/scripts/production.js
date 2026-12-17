const { loadEnv } = require('vite')
const env=loadEnv('hosted',process.cwd(),['WX_APPID','VITE_'])
if (!env.WX_APPID || env.WX_APPID==='touristappid' || !env.VITE_API_ORIGIN || !env.VITE_TEST_API_ORIGIN || env.VITE_CLOUD_ENV) {
  console.error('请在 miniapp/.env.local 填写 WX_APPID、清空 VITE_CLOUD_ENV，并检查 .env.hosted 中的两个域名')
  process.exitCode=1
}
