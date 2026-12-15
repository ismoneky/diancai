const fs = require('node:fs')
const path = require('node:path')

// 云函数只复制到微信工程，服务端依赖由微信开发者工具上传时安装。
module.exports = function bundleCloud(root, output, env) {
  const configFile = path.join(output, 'project.config.json')
  const config = JSON.parse(fs.readFileSync(configFile, 'utf8'))
  if (env.VITE_API_ORIGIN && env.VITE_CLOUD_ENV) throw new Error('请选择自建服务或云开发其中一种')
  if (env.VITE_API_ORIGIN && !/^https:\/\/[a-zA-Z0-9.-]+$/.test(env.VITE_API_ORIGIN)) {
    throw new Error('VITE_API_ORIGIN 应填写 HTTPS 域名，末尾不加斜杠')
  }
  if (env.VITE_CLOUD_ENV) config.cloudfunctionRoot = 'cloudfunctions/'
  else delete config.cloudfunctionRoot
  if (env.WX_APPID) config.appid = env.WX_APPID
  if (env.VITE_CLOUD_ENV || env.VITE_API_ORIGIN) config.setting.urlCheck = true
  fs.writeFileSync(configFile, JSON.stringify(config, null, 2))
  if (!env.VITE_CLOUD_ENV) return
  fs.cpSync(path.join(root, 'cloudfunctions/sishi'), path.join(output, 'cloudfunctions/sishi'), {
    recursive: true, filter: file => path.basename(file) !== 'node_modules'
  })
}
