const { DatabaseSync } = require('node:sqlite')
const { mkdirSync } = require('node:fs')
const path = require('node:path')
const express = require('express')
const { documents, createService } = require('../cloudfunctions/sishi/service')
const { check,uploaded } = require('../cloudfunctions/sishi/model')
const { categories } = require('../cloudfunctions/sishi/starter')
const { auth } = require('./auth')
const { images } = require('./images')
const { defaults,platform,covers } = require('./platform')
const { snapshot,history } = require('./backup')
const workspaceOps=new Set(['state','member','rotate','rename','saveRecipe','deleteRecipe','batchRecipes',
  'search','lookup','collect','editDish','purchase','stage'])

function createServer(options) {
  options={production:true,...options}
  const {dir,production,seed}=options
  if (production && (!options.appId || options.appId==='touristappid' || !options.appSecret)) {
    throw new Error('正式环境必须配置 WX_APPID 和 WX_APP_SECRET')
  }
  mkdirSync(dir,{recursive:true,mode:0o700})
  const sqlite = new DatabaseSync(path.join(dir,'sishi.db'))
  sqlite.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY, value TEXT NOT NULL)')
  const read = sqlite.prepare('SELECT value FROM docs WHERE id = ?')
  const write = sqlite.prepare('INSERT OR REPLACE INTO docs(id,value) VALUES(?,?)')
  const summary=sqlite.prepare("SELECT value FROM docs WHERE id GLOB 'u*' OR id GLOB 'k*'")
  if (!read.get('platform')) write.run('platform',JSON.stringify(defaults()))
  function readDoc(key) {
    const row=JSON.parse(read.get(key)?.value || 'null')
    if (row?.recipes) for (const r of row.recipes) r.category ??= categories[r.image] || ''
    return row
  }
  let waiting = Promise.resolve()
  function transaction(work) {
    const job = waiting.then(async () => {
      sqlite.exec('BEGIN IMMEDIATE')
      try {
        const db = documents(readDoc,!production && seed ? require('./demo') : null)
        db.config=await db.get('platform')
        db.summaries=function* () { for (const {value} of summary.iterate()) yield JSON.parse(value) }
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

  const app = express()
  app.disable('x-powered-by')
  app.use((req,res,next)=>{
    if (!production && !['localhost','127.0.0.1','[::1]'].includes(req.hostname)) return res.sendStatus(403)
    res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'})
    next()
  })
  const assets=images(app,dir)
  const run=createService({transaction,...assets})
  const json=express.json({limit:'1mb'}), upload=express.json({limit:'9mb'})
  app.use('/api',(req,res,next)=>{
    res.set('Cache-Control','no-store')
    if (!req.is('application/json')) return res.status(415).json({error:'需要 JSON 请求'})
    return (req.path==='/sishi' || req.path==='/admin' ? upload : json)(req,res,next)
  })
  const {mini,web,isAdmin}=auth(app,sqlite,options)
  app.post('/api/sishi',mini,async (req,res)=>{
    res.json(assets.withCovers(await run(req.uid,req.body)))
  })

  let backingUp=false
  async function admin(uid,p) {
    check(typeof p?.op==='string','无效请求')
    const manager=isAdmin(uid)
    if (p.op==='init') {
      const state=await run(uid,{op:'state',room:p.room},true)
      return {...state,platform:manager,covers,config:readDoc('platform')}
    }
    if (p.op==='backup' || p.op==='history') {
      check(manager,'仅限平台管理员')
      if (p.op==='backup') {
        check(!backingUp,'正在备份中')
        backingUp=true
        try { await snapshot(dir) } finally { backingUp=false }
      }
      return history(dir)
    }
    const workspace=workspaceOps.has(p.op)
    if (workspace) check(p.room,'请选择厨房')
    else check(manager,'仅限平台管理员')
    let file
    if (p.imageData) {
      check(['savePublic','saveRecipe'].includes(p.op) && typeof p.imageData==='string' && p.data,'无效图片')
      if (workspace) await run(uid,{op:'access',room:p.room},true)
      file=await assets.storeImage(null,Buffer.from(p.imageData,'base64'),'covers')
      p.data={...p.data,image:'cover-'+path.basename(file,'.jpg'),[uploaded]:true}
    }
    try {
      if (workspace) return await run(uid,p,true)
      return await transaction(db=>platform(db,uid,p,isAdmin,id=>options.admins?.includes(id)))
    } catch (err) {
      if (file) await assets.deleteImage(file).catch(()=>{})
      throw err
    }
  }
  app.post('/api/admin',web,async(req,res)=>res.json(assets.withCovers(await admin(req.uid,req.body))))
  app.use('/api',(_,res)=>res.status(404).json({error:'接口不存在'}))
  app.use('/admin',express.static(path.join(__dirname,'../dist/admin')))
  app.use('/static',express.static(path.join(__dirname,'../static')))
  if (!production) {
    app.use(express.static(path.join(__dirname,'../dist/build/h5')))
    app.use(express.static(path.join(__dirname,'../unpackage/dist/build/h5')))
  } else app.get('/',(_,res)=>res.redirect('/admin/'))
  app.use((err,req,res,next)=>{
    if (err.safe) return res.status(400).json({error:err.message})
    if (err.status===404) return res.sendStatus(404)
    if (err.status===413 || err.status===400) return res.status(400).json({error:'文件过大或请求格式有误'})
    console.error('请求失败',err.code || err.name)
    res.status(500).json({error:'暂时无法处理，请稍后再试'})
  })
  return {app,run,close:()=>sqlite.close()}
}
module.exports={createServer,start}
if (require.main===module) start()
function start(production=true) {
  const port=Number(process.env.PORT || 3211)
  const {app,close}=createServer({
    production, dir:path.resolve(process.env.DATA_DIR || path.join(__dirname,'../data',production?'production':'')),
    seed:process.env.DEMO!=='0',appId:process.env.WX_APPID,appSecret:process.env.WX_APP_SECRET,
    admins:production ? (process.env.ADMIN_USER_IDS || '').split(',').map(v=>v.trim()).filter(Boolean) : undefined
  })
  const server=app.listen(port,'127.0.0.1',()=>console.log(
    (production?'正式服务':'本机预览，禁止公网转发')+'  http://127.0.0.1:'+port+'/admin/'))
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>server.close(close))
}
