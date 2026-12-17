import { Injectable, OnModuleDestroy } from '@nestjs/common'
import { DatabaseSync, StatementSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { Config } from './config'
import { Relations } from './relations'
import { databaseId, openExisting, checkMount } from './storage'
import { categories, documents, Document, Documents, starter, Transaction } from './domain'

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  readonly sql: DatabaseSync
  private readonly select: StatementSync
  private readonly upsert: StatementSync
  private readonly relations: Relations
  private readonly fileId?: string
  private queue: Promise<unknown> = Promise.resolve()

  constructor(private readonly config: Config) {
    const { project } = config.options
    if (project) {
      const existing = openExisting(config.dir, project)
      this.sql = existing.db
      this.fileId = existing.id
    } else {
      mkdirSync(config.dir, { recursive: true, mode: 0o700 })
      this.sql = new DatabaseSync(join(config.dir, 'sishi.db'))
    }
    this.sql.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY, value TEXT NOT NULL)')
    this.relations = new Relations(this.sql)
    try { this.relations.migrate() } catch (error) { this.sql.close(); throw error }
    if (project) this.sql.prepare("INSERT OR IGNORE INTO docs(id,value) VALUES('storage',?)").run(JSON.stringify(project))
    this.select = this.sql.prepare('SELECT value FROM docs WHERE id = ?')
    this.upsert = this.sql.prepare('INSERT INTO docs(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value')
    if (!this.read('platform')) {
      this.save('platform', {
        id: 'platform', rev: 1, categories: ['荤菜','素菜','汤羹','主食','甜品','饮品'],
        avatars: Array.from({ length: 9 }, (_, i) => i),
        themes: ['home','garden','hotpot','birthday','moon'],
        online: true, allowCreate: true, notice: '', recipes: starter()
      })
    }
  }

  hasCurrentStorage(): boolean {
    const { project } = this.config.options
    if (!project) return true
    try { return databaseId(this.config.dir,project) === this.fileId }
    catch { return false }
  }

  isReady(): boolean {
    try {
      if (this.config.options.project) checkMount(this.config.dir)
      return this.hasCurrentStorage() && !!this.sql.prepare("SELECT 1 FROM docs WHERE id = 'platform'").get()
    } catch {
      return false
    }
  }

  read = (key: string): Document | null => {
    if (key.startsWith('u')) return this.relations.user(key)
    const value = this.select.get(key)?.value
    if (typeof value !== 'string') return null
    const row = JSON.parse(value)
    if (key.startsWith('e')) return this.relations.gathering(row)
    for (const r of row?.recipes || []) r.category ??= categories[r.image] || ''
    return key.startsWith('k') ? this.relations.kitchen(row) : row
  }

  private save(key: string, row: Document) {
    if (key.startsWith('u')) return this.relations.saveUser(row)
    if (key.startsWith('k')) row = this.relations.saveKitchen(row)
    if (key.startsWith('e')) row = this.relations.saveGathering(row)
    this.upsert.run(key, JSON.stringify(row))
  }

  // 所有命令共用同一条写队列，避免异步操作交错进入同一连接的事务。
  transaction: Transaction = <T>(work: (db: Documents) => Promise<T>) => {
    const job = this.queue.then(async () => {
      this.sql.exec('BEGIN IMMEDIATE')
      try {
        const seed = !this.config.production && this.config.options.seed ? require('../domain/demo') : null
        const db: Documents = documents(this.read, seed)
        db.config = (await db.get('platform'))!
        const result = await work(db)
        // 先创建账号和厨房，再落库引用它们的成员、小聚记录。
        for (const [key, row] of db.changes) if (key.startsWith('u')) this.save(key, row)
        for (const [key, row] of db.changes) if (key.startsWith('k')) this.save(key, row)
        for (const [key, row] of db.changes) if (!/^[uk]/.test(key)) this.save(key, row)
        // 请求可能在队列里等待。提交前再核对一次，避免向被移走的库确认写入。
        if (!this.hasCurrentStorage()) throw new Error('数据目录或数据库文件已变化')
        this.sql.exec('COMMIT')
        return result
      } catch (err) {
        this.sql.exec('ROLLBACK')
        throw err
      }
    })
    this.queue = job.then(() => undefined, () => undefined)
    return job
  }

  async onModuleDestroy() {
    await this.queue
    this.sql.close()
  }
}
