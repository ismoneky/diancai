const { DatabaseSync, backup } = require('node:sqlite')
const { mkdir, mkdtemp, copyFile, rename, readdir, rm, readFile } = require('node:fs/promises')
const path = require('node:path')
const { check } = require('../cloudfunctions/sishi/model')

const root = dir => path.join(dir,'backups')
async function history(dir) {
  const names=await readdir(root(dir)).catch(err=>{ if (err.code==='ENOENT') return []; throw err })
  const remote=await readFile(path.join(dir,'last-offsite'),'utf8').catch(()=>'')
  return {snapshots:names.filter(name=>/^\d{4}-\d\d-\d\dT[\d-]+Z$/.test(name)).sort().reverse(),remote:remote.trim()}
}
async function snapshot(dir) {
  await mkdir(root(dir),{recursive:true,mode:0o700})
  const temp=await mkdtemp(path.join(root(dir),'.pending-'))
  const dest=path.join(temp,'sishi.db')
  try {
    const db=new DatabaseSync(path.join(dir,'sishi.db'),{readOnly:true})
    try { await backup(db,dest) } finally { db.close() }
    const copy=new DatabaseSync(dest)
    const files=new Set()
    try {
      copy.exec('DROP TABLE IF EXISTS sessions; VACUUM')
      check(copy.prepare('PRAGMA quick_check').get().quick_check==='ok','备份完整性检查未通过')
      for (const {value} of copy.prepare('SELECT value FROM docs').iterate()) {
        JSON.parse(value, (key,v)=>{
          if (key==='image' && /^cover-[a-f0-9]{44}$/.test(v)) files.add('covers/'+v.slice(6)+'.jpg')
          if (key==='file' && /^\/photos\/[a-f0-9]{44}\.jpg$/.test(v)) files.add(v.slice(1))
          return v
        })
      }
    } finally { copy.close() }
    for (const type of ['photos','covers']) await mkdir(path.join(temp,type))
    for (const file of files) await copyFile(path.join(dir,file),path.join(temp,file))
    const name=new Date().toISOString().replace(/[:.]/g,'-')
    await rename(temp,path.join(root(dir),name))
    // 只轮换本工具创建的本机快照，不处理异地数据。
    for (const old of (await history(dir)).snapshots.slice(3)) await rm(path.join(root(dir),old),{recursive:true,force:true})
    return path.join(root(dir),name)
  } catch (err) {
    await rm(temp,{recursive:true,force:true})
    throw err
  }
}
module.exports={snapshot,history}
if (require.main===module) {
  const dir=process.env.DATA_DIR || path.resolve(__dirname,'../data',process.env.NODE_ENV==='production'?'production':'')
  snapshot(dir).then(console.log).catch(err=>{console.error(err.message);process.exitCode=1})
}
