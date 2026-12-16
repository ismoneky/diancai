// HBuilderX 和 npm 都从工程根目录读取 main.js、manifest.json 和 pages.json。
const path = require('node:path')
process.env.UNI_INPUT_DIR = path.resolve(__dirname, '..')
require('@dcloudio/vite-plugin-uni/bin/uni.js')
