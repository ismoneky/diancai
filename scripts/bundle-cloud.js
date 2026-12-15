// Copy the deployable function separately so the mini program never bundles the server SDK.
require('./cloud-env')
const fs = require('node:fs')
const path = require('node:path')
const dir = path.resolve(process.env.UNI_OUTPUT_DIR || 'dist/build/mp-weixin')
const configFile = path.join(dir,'project.config.json')
const config = JSON.parse(fs.readFileSync(configFile, 'utf8'))
config.cloudfunctionRoot = 'cloudfunctions/'
if (process.env.WX_APPID) config.appid = process.env.WX_APPID
if (process.env.VITE_CLOUD_ENV) config.setting.urlCheck = true
fs.writeFileSync(configFile, JSON.stringify(config,null,2))
fs.cpSync('cloudfunctions/sishi', path.join(dir, 'cloudfunctions/sishi'), {
  recursive: true, filter: p => path.basename(p) !== 'node_modules'
})
