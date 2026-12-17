import { accessSync, constants, existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'

export type Project = 'sishi' | 'sishi-test'

// 容器即使漏传 APP_ENV，也不能退回普通服务器的默认存储路径。
export function inContainer() {
  return process.env.APP_ENV !== undefined || process.env.SISHI_BIND === '0.0.0.0'
    || existsSync('/.dockerenv') || existsSync('/run/.containerenv')
}

export function containerStorage() {
  const env = process.env.APP_ENV
  if (env !== 'test' && env !== 'production') throw new Error('容器必须配置 APP_ENV=test 或 production')
  const project: Project = env === 'test' ? 'sishi-test' : 'sishi'
  const dir = process.env.DATA_DIR
  if (!dir || !isAbsolute(dir) || resolve(dir) === '/') throw new Error('DATA_DIR 必须是独立的绝对路径')
  checkMount(resolve(dir))
  return { project, dir: resolve(dir) }
}

export function checkMount(dir: string) {
  let persistent = false
  for (const line of readFileSync('/proc/self/mountinfo', 'utf8').split('\n')) {
    const fields = line.split(' ')
    const path = fields[4]?.replace(/\\([0-7]{3})/g, (_, code) => String.fromCharCode(parseInt(code, 8)))
    if (path?.startsWith(dir + '/')) throw new Error('DATA_DIR 内存在其他挂载，请完整挂载数据目录')
    if (path !== dir) continue
    const separator = fields.indexOf('-')
    const type = fields[separator + 1]
    persistent = separator >= 6 && fields[5].split(',').includes('rw')
      && !!type && !['overlay','overlayfs','aufs','tmpfs','ramfs','rootfs','devtmpfs'].includes(type)
  }
  if (!persistent || !existsSync(dir) || realpathSync(dir) !== dir) throw new Error('DATA_DIR 必须单独挂载到可写的持久存储')
  accessSync(dir, constants.R_OK | constants.W_OK | constants.X_OK)
  for (const name of ['sishi.db-wal','sishi.db-shm','sishi.db-journal','photos','covers','avatars','backups']) {
    if (lstatSync(join(dir,name),{throwIfNoEntry:false})?.isSymbolicLink()) {
      throw new Error('持久存储中不能使用符号链接')
    }
  }
}

export function databaseId(dir: string, project: Project) {
  const marker = join(dir, '.sishi-environment')
  if (!lstatSync(marker, {throwIfNoEntry:false})?.isFile()) throw new Error('缺少数据目录环境标记')
  if (readFileSync(marker,'utf8').trim() !== project) throw new Error('数据目录属于另一个环境')
  const file = lstatSync(join(dir,'sishi.db'), {bigint:true,throwIfNoEntry:false})
  if (!file?.isFile() || !file.size) throw new Error('数据库丢失或为空，请核对挂载或恢复快照')
  return file.dev + ':' + file.ino
}

// 启动只打开既有库。即使检查后文件被移走，SQLite 的 mode=rw 也不会重建它。
export function openExisting(dir: string, project: Project, readOnly = false) {
  const id = databaseId(dir,project)
  const uri = pathToFileURL(join(dir,'sishi.db')).href
  const db = new DatabaseSync(uri + (readOnly ? '?mode=ro' : '?mode=rw'), {readOnly})
  try {
    const platform = db.prepare("SELECT value FROM docs WHERE id='platform'").get()
    if (!platform || JSON.parse(String(platform.value))?.id !== 'platform') throw new Error('数据库缺少平台记录')
    const stamp = db.prepare("SELECT value FROM docs WHERE id='storage'").get()
    if (stamp && JSON.parse(String(stamp.value)) !== project) throw new Error('数据库属于另一个环境')
    return {db, id}
  } catch (error) {
    db.close()
    throw error
  }
}
