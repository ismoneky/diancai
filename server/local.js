const { DatabaseSync } = require('node:sqlite')
const { createHash, randomBytes } = require('node:crypto')
const { mkdirSync } = require('node:fs')
const path = require('node:path')
const sharp = require('sharp')
const express = require('express')
const { documents, createService } = require('../cloudfunctions/sishi/service')
const demo = require('./demo')

function createLocal(dir,seed = true) {
  const folder = path.join(dir,'photos')
  mkdirSync(folder,{recursive:true})
  const sqlite = new DatabaseSync(path.join(dir,'sishi.db'))
  sqlite.exec('CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY, value TEXT NOT NULL)')
  const read = sqlite.prepare('SELECT value FROM docs WHERE id = ?')
  const write = sqlite.prepare('INSERT OR REPLACE INTO docs(id,value) VALUES(?,?)')
  // Linearize local commands. Network/asset work happens outside the short transactions.
  let waiting = Promise.resolve()
  function transaction(work) {
    const job = waiting.then(async () => {
      sqlite.exec('BEGIN IMMEDIATE')
      try {
        const db = documents(key => JSON.parse(read.get(key)?.value || 'null'),seed ? demo : null)
        const result = await work(db)
        for (const [key,value] of db.changes) write.run(key,JSON.stringify(value))
        sqlite.exec('COMMIT')
        return result
      } catch (e) {
        sqlite.exec('ROLLBACK')
        throw e
      }
    })
    waiting = job.catch(()=>{})
    return job
  }
  const run = createService({
    transaction,
    async storeImage(key, input) {
      const name = randomBytes(22).toString('hex') + '.jpg'
      await sharp(input,{limitInputPixels:40000000}).rotate().resize(1280,1280,{fit:'inside',withoutEnlargement:true}).jpeg({quality:83}).toFile(path.join(folder,name))
      return '/photos/'+name
    },
    async deleteImage(file) {
      if (/^\/photos\/[0-9a-f]{44}\.jpg$/.test(file)) {
        await require('node:fs/promises').unlink(path.join(folder,path.basename(file)))
      }
    },
    urls: files => files
  })
  const app = express()
  app.disable('x-powered-by')
  app.use('/api',express.json({limit:'9mb'}))
  app.post('/api/session',(_,res) => res.json({ token:randomBytes(32).toString('hex') }))
  app.post('/api/sishi',async (req,res) => {
    const key = req.get('authorization') || ''
    if (!/^Bearer [0-9a-f]{64}$/.test(key)) return res.status(401).json({error:'请重新进入小程序'})
    const uid = 'u'+createHash('sha256').update(key).digest('hex').slice(0,18)
    try { res.json(await run(uid,req.body)) }
    catch (e) {
      if (!e.safe) console.error(e)
      res.json({ error:e.safe ? e.message : '暂时无法处理，请稍后再试' })
    }
  })
  app.use('/photos',express.static(folder,{index:false}))
  app.use(express.static(path.join(__dirname,'../dist/build/h5')))
  app.use((err,req,res,next) => res.status(400).json({error:'文件过大或请求格式有误'}))
  return { app, run, close:()=>sqlite.close() }
}
module.exports = { createLocal }
if (require.main === module) {
  const port = Number(process.env.PORT || 3211)
  const { app,close } = createLocal(process.env.DATA_DIR || path.join(__dirname,'../data'),process.env.DEMO !== '0')
  const server = app.listen(port,'127.0.0.1',()=>console.log('四时三餐  http://127.0.0.1:'+port+'/'))
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>server.close(close))
}
