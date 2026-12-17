const { createHash } = require('node:crypto')
const { documents, createService } = require('../../../server/src/domain/service')

function createHandler(cloud) {
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, throwOnNotFound:false })
  const db = cloud.database({ throwOnNotFound:false })
  const run = createService({
    transaction: work => db.runTransaction(async tx => {
      const collection = tx.collection('sishi')
      const store = documents(async key => {
        const { data } = await collection.doc(key).get()
        return data?.value || null
      })
      const result = await work(store)
      for (const [key,value] of store.changes) await collection.doc(key).set({data:{value}})
      return result
    }),
    async storeImage(key,data) {
      const suffix = data[0] === 137 ? '.png' : '.jpg'
      const res = await cloud.uploadFile({ cloudPath:'sishi/' + key + suffix, fileContent:data })
      return res.fileID
    },
    async deleteImage(file) {
      await cloud.deleteFile({fileList:[file]})
    },
    async present(command, { entries, assets }) {
      const ids = Object.keys(assets)
      const result = command.op === 'diaryPage' ? { entries, photos: {} } : { photos: {} }
      if (!ids.length) return result
      const { fileList } = await cloud.getTempFileURL({ fileList:ids.map(key => ({fileID:assets[key],maxAge:600})) })
      result.photos = Object.fromEntries(ids.map((key,i) => [key,fileList[i]?.tempFileURL || '']))
      return result
    }
  })
  return async event => {
    const { OPENID, APPID } = cloud.getWXContext()
    if (!OPENID || !APPID) return { error:'请通过微信小程序进入' }
    const uid = 'u' + createHash('sha256').update(APPID + '/' + OPENID).digest('hex').slice(0,18)
    try {
      return await run(uid,event)
    } catch (e) {
      if (!e.safe) console.error(e)
      return { error:e.safe ? e.message : '云端暂时无法处理，请刷新重试' }
    }
  }
}
module.exports = { createHandler }
