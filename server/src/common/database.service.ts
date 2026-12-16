import { Injectable, OnModuleDestroy } from '@nestjs/common'
import { DatabaseSync, StatementSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { Config } from './config'
import { categories, documents, Document, Documents, starter, Transaction } from './domain'

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  readonly sql: DatabaseSync
  private readonly select: StatementSync
  private readonly upsert: StatementSync
  private readonly summary: StatementSync
  private queue: Promise<unknown> = Promise.resolve()

  constructor(private readonly config: Config) {
    mkdirSync(config.dir, { recursive: true, mode: 0o700 })
    this.sql = new DatabaseSync(join(config.dir, 'sishi.db'))
    this.sql.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY, value TEXT NOT NULL)')
    this.select = this.sql.prepare('SELECT value FROM docs WHERE id = ?')
    this.upsert = this.sql.prepare('INSERT OR REPLACE INTO docs(id,value) VALUES(?,?)')
    this.summary = this.sql.prepare("SELECT value FROM docs WHERE id GLOB 'u*' OR id GLOB 'k*'")
    if (!this.read('platform')) {
      this.save('platform', {
        id: 'platform', rev: 1, categories: ['荤菜','素菜','汤羹','主食','甜品','饮品'],
        avatars: Array.from({ length: 9 }, (_, i) => i),
        themes: ['home','garden','hotpot','birthday','moon'],
        online: true, allowCreate: true, notice: '', recipes: starter()
      })
    }
  }

  read = (key: string): Document | null => {
    const value = this.select.get(key)?.value
    if (typeof value !== 'string') return null
    const row = JSON.parse(value)
    for (const r of row?.recipes || []) r.category ??= categories[r.image] || ''
    return row
  }

  private save(key: string, row: Document) {
    this.upsert.run(key, JSON.stringify(row))
  }

  private *summaries() {
    for (const { value } of this.summary.iterate()) yield JSON.parse(String(value))
  }

  // 所有命令共用同一条写队列，避免异步操作交错进入同一连接的事务。
  transaction: Transaction = <T>(work: (db: Documents) => Promise<T>) => {
    const job = this.queue.then(async () => {
      this.sql.exec('BEGIN IMMEDIATE')
      try {
        const seed = !this.config.production && this.config.options.seed ? require('../../../shared/domain/demo') : null
        const db: Documents = documents(this.read, seed)
        db.config = (await db.get('platform'))!
        db.summaries = this.summaries.bind(this)
        const result = await work(db)
        for (const [key, row] of db.changes) this.save(key, row)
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
