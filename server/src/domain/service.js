const { execute } = require('./actions')
const { check, id } = require('./model')
const { search, lookup } = require('./search')

// Buffer writes until all reads and permission checks have completed.
function documents(read, seed) {
  const rows = new Map()
  const changes = new Map()
  return {
    changes, seed, removed:[],
    async get(key) {
      if (!rows.has(key)) rows.set(key, await read(key))
      return rows.get(key)
    },
    save(row) {
      rows.set(row.id,row)
      changes.set(row.id,row)
    }
  }
}
function createService({ transaction, storeImage, deleteImage, present }) {
  return async (uid, payload, workspace = false) => {
    check(payload && typeof payload.op === 'string','无效请求')
    const run = input => transaction(db => execute(db,uid,input,workspace))
    if (payload.op === 'search' || payload.op === 'lookup') {
      await run({ op:'access', room:payload.room, meal:payload.meal, online:true })
      if (payload.op === 'search') return { items:search(payload.q) }
      const recipe = await lookup(payload.index)
      check(recipe,'暂时取不到这份菜谱，可以先手写菜名，稍后再补做法')
      return { recipe }
    }
    const record = payload.op === 'record'
    const withCleanup = async work => {
      const {result,removed}=await transaction(async db=>({
        result:await work(db), removed:db.removed
      }))
      for (const file of removed) await deleteImage(file).catch(()=>console.warn('Unable to remove unused image'))
      return result
    }
    if ((payload.op === 'remember' || record) && payload.image) {
      const { room, meal, image } = payload
      await run({ op:record?'access':'authorizePhoto', room, meal })
      check(typeof image === 'string' && image.length < 8*1024*1024,'请压缩照片后重试')
      const data = Buffer.from(image,'base64')
      check(data.length > 12 && (data[0] === 255 && data[1] === 216 || data[0] === 137 && data[1] === 80),'请选择 JPG 或 PNG 照片')
      const key = id('p')
      const file = await storeImage(key,data)
      try {
        return await withCleanup(async db => {
          if (record) return execute(db,uid,payload,workspace,file)
          db.save({ id:key, uid, meal, file })
          return execute(db,uid,{op:'remember',room,meal,photo:key,text:payload.text})
        })
      } catch (err) {
        await deleteImage(file).catch(()=>console.warn('Unable to discard incomplete upload'))
        throw err
      }
    }
    if (payload.op === 'forget' || payload.op === 'deleteRecord' || payload.op === 'profile' || record) {
      return withCleanup(db=>execute(db,uid,payload,workspace))
    }
    const result = await run(payload)
    if (payload.op === 'diaryPage' || payload.op === 'photos') return present(payload, result, uid)
    return result
  }
}
module.exports = { documents, createService }
