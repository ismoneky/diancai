const { createServer } = require('../dist/main')
const sharp = require('sharp')

exports.createLocal = dir => createServer({ dir, production: false })

// 用内存中的小图测试上传、替换和备份，单独检出服务端也能运行。
exports.samplePhoto = async (background = '#b84932') => {
  const image = await sharp({create:{width:8,height:8,channels:3,background}}).jpeg().toBuffer()
  return image.toString('base64')
}
