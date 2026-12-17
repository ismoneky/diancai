import { DatabaseSync, backup } from 'node:sqlite'
import { mkdir, mkdtemp, copyFile, rename, readdir, rm, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { check } from './common/domain'
import { environment } from './common/config'
import { containerStorage, openExisting } from './common/storage'

const root = (dir: string) => path.join(dir,'backups')
export async function history(dir: string) {
  const names=await readdir(root(dir)).catch(err=>{ if (err.code==='ENOENT') return []; throw err })
  const remote=await readFile(path.join(dir,'last-offsite'),'utf8').catch(()=>'')
  return {snapshots:names.filter(name=>/^\d{4}-\d\d-\d\dT[\d-]+Z$/.test(name)).sort().reverse(),remote:remote.trim()}
}
async function copySnapshot(db: DatabaseSync, dir: string, temp: string) {
  const dest=path.join(temp,'sishi.db')
  await backup(db,dest)
  const copy=new DatabaseSync(dest)
  const files=new Set<string>()
  try {
    copy.exec('DROP TABLE IF EXISTS sessions; VACUUM')
    check(copy.prepare('PRAGMA quick_check').get()?.quick_check==='ok','备份完整性检查未通过')
    const marker = '.sishi-environment'
    const project = await readFile(path.join(dir,marker),'utf8').catch(err=>{
      if (err.code==='ENOENT') return undefined
      throw err
    })
    const stamp = copy.prepare("SELECT value FROM docs WHERE id='storage'").get()
    if (project !== undefined || stamp) {
      const label = project?.trim()
      check(label === 'sishi' || label === 'sishi-test','备份源缺少有效环境标记')
      check(!stamp || JSON.parse(String(stamp.value)) === label,'备份源与数据库环境不符')
      await writeFile(path.join(temp,marker),label,{mode:0o600})
    }
    const addAvatar=(value: unknown)=>{
      if (typeof value==='string' && /^avatar-[a-f0-9]{44}$/.test(value)) files.add('avatars/'+value.slice(7)+'.jpg')
    }
    if (Number(copy.prepare('PRAGMA user_version').get()?.user_version)>=2) {
      for (const {avatar} of copy.prepare('SELECT avatar FROM users UNION SELECT avatar FROM gathering_members').iterate()) {
        addAvatar(avatar)
      }
    }
    for (const {value} of copy.prepare('SELECT value FROM docs').iterate()) {
      JSON.parse(String(value), (key,v)=>{
        if (key==='avatar') addAvatar(v)
        if (key==='image' && /^cover-[a-f0-9]{44}$/.test(v)) files.add('covers/'+v.slice(6)+'.jpg')
        if (key==='file' && /^\/photos\/[a-f0-9]{44}\.jpg$/.test(v)) files.add(v.slice(1))
        return v
      })
    }
  } finally { copy.close() }
  for (const type of ['photos','covers','avatars']) await mkdir(path.join(temp,type))
  for (const file of files) await copyFile(path.join(dir,file),path.join(temp,file))
}

export async function snapshot(dir: string) {
  await mkdir(root(dir),{recursive:true,mode:0o700})
  const db=new DatabaseSync(path.join(dir,'sishi.db'),{readOnly:true})
  try {
    const version=db.prepare('PRAGMA data_version')
    for (let attempt=1; ; attempt++) {
      const before=version.get()?.data_version
      const temp=await mkdtemp(path.join(root(dir),'.pending-'))
      const name=new Date().toISOString().replace(/[:.]/g,'-')
      const folder=path.join(root(dir),name)
      try {
        await copySnapshot(db,dir,temp)
        await rename(temp,folder)
      } catch (err) {
        await rm(temp,{recursive:true,force:true})
        // 换图先提交数据库，再清理旧图。仅当复制缺图且另一个连接已提交变更时重取整份快照。
        const failure=err as NodeJS.ErrnoException
        if (attempt<3 && failure.code==='ENOENT' && failure.syscall==='copyfile'
          && version.get()?.data_version!==before) continue
        throw err
      }
      // 仅在新快照完整发布之后轮换，失败不挤占之前的备份。
      for (const old of (await history(dir)).snapshots.slice(3)) await rm(path.join(root(dir),old),{recursive:true,force:true})
      return folder
    }
  } finally { db.close() }
}
async function runBackup() {
  const { dir, production } = environment()
  if (production && (process.env.APP_ENV !== undefined || process.env.SISHI_BIND === '0.0.0.0')) {
    const { project } = containerStorage()
    openExisting(dir, project, true).db.close()
  }
  // 部署脚本用标准输出取得快照目录，源路径只写入日志。
  console.error('备份源目录',dir)
  console.log(await snapshot(dir))
}
if (require.main===module) runBackup().catch(err=>{console.error(err.message);process.exitCode=1})
