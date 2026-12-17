import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { snapshot } from './backup'
import { Config, environment } from './common/config'
import { DatabaseService } from './common/database.service'
import { containerStorage, openExisting } from './common/storage'
import { schemaVersion } from './common/relations'

// 只在发布脚本的临时容器运行，常驻服务没有初始化开关。
async function prepare() {
  const [expected, action, probe] = process.argv.slice(2)
  const { dir, project } = containerStorage()
  if (project !== expected) throw new Error('APP_ENV 和发布目标不符')
  if (!/^\.sishi-probe\.[a-zA-Z0-9]{12}$/.test(probe)
    || !lstatSync(join(dir,probe), {throwIfNoEntry:false})?.isFile()
    || readFileSync(join(dir,probe),'utf8') !== project) {
    throw new Error('容器读不到宿主机的校验文件，请核对数据挂载')
  }
  const config = new Config({ ...environment(), dir })
  if (action === 'init') {
    if (readdirSync(dir).some(name => name !== probe && name !== 'lost+found')) {
      throw new Error('首次初始化只允许使用空目录，已有数据请直接发布')
    }
    writeFileSync(join(dir,'.sishi-environment'), project, {flag:'wx', mode:0o600})
    writeFileSync(join(dir,'sishi.db'), '', {flag:'wx', mode:0o600})
    const db = new DatabaseService(config)
    try {
      db.sql.prepare("INSERT INTO docs(id,value) VALUES('storage',?)").run(JSON.stringify(project))
    } finally { await db.onModuleDestroy() }
    console.log('已初始化', project)
    return
  }
  if (action !== 'deploy' && action !== 'rollback') throw new Error('未知发布操作')
  const { db } = openExisting(dir, project, true)
  try {
    if (Number(db.prepare('PRAGMA user_version').get()!.user_version) > schemaVersion) {
      throw new Error('镜像不支持现有数据库版本')
    }
  } finally { db.close() }
  console.log('发布前备份', await snapshot(dir))
}

prepare().catch(error => {
  console.error('发布准备失败', error.message)
  process.exitCode = 1
})
