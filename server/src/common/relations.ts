import { DatabaseSync } from 'node:sqlite'
import { Document, validId } from './domain'

export const schemaVersion = 2

// 业务层仍可与单机版共用对象。账号、成员资格由表维护，docs 只保存其他业务内容。
export class Relations {
  constructor(private readonly sql: DatabaseSync) {}

  migrate() {
    this.sql.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE')
    try {
      const version = Number(this.sql.prepare('PRAGMA user_version').get()!.user_version)
      if (version > schemaVersion) throw new Error('数据库版本高于当前程序')
      if (version < 1) this.migrateAccounts()
      if (version < 2) this.migrateGatherings()
      this.sql.exec('COMMIT')
    } catch (error) {
      this.sql.exec('ROLLBACK')
      throw error
    }
  }

  private migrateAccounts() {
    this.sql.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY, nickname TEXT NOT NULL DEFAULT '', avatar TEXT NOT NULL DEFAULT '0',
        taste TEXT NOT NULL DEFAULT '', avoid TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','disabled','deleted')),
        has_recorded INTEGER NOT NULL DEFAULT 0, visits TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, last_login_at INTEGER
      );
      CREATE TABLE wechat_identities (
        id INTEGER PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
        app_id TEXT NOT NULL, open_id TEXT NOT NULL, union_id TEXT,
        wx_nickname TEXT NOT NULL DEFAULT '', wx_avatar TEXT,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
        UNIQUE(app_id,open_id), UNIQUE(user_id)
      );
      CREATE TABLE kitchens (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, owner_id TEXT NOT NULL REFERENCES users(id),
        status TEXT NOT NULL CHECK(status IN ('active','disabled')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
      CREATE TABLE kitchen_members (
        kitchen_id TEXT NOT NULL REFERENCES kitchens(id), user_id TEXT NOT NULL REFERENCES users(id),
        role TEXT NOT NULL CHECK(role IN ('owner','family','friend')),
        status TEXT NOT NULL CHECK(status IN ('active','removed','left')),
        joined_at INTEGER NOT NULL, invited_by TEXT REFERENCES users(id),
        PRIMARY KEY(kitchen_id,user_id)
      );
      CREATE INDEX kitchens_for_user ON kitchen_members(user_id,status,joined_at);
      CREATE UNIQUE INDEX one_owner ON kitchen_members(kitchen_id) WHERE role='owner' AND status='active';
    `)
    const remove = this.sql.prepare('DELETE FROM docs WHERE id=?')
    for (const user of this.legacy('u')) {
      if (user.name==='小家主人' && user.nickname===undefined) user.nickname=''
      this.saveUser(user)
      remove.run(user.id)
    }
    for (const kitchen of this.legacy('k')) {
      const content = this.saveKitchen(kitchen)
      this.sql.prepare('UPDATE docs SET value=? WHERE id=?').run(JSON.stringify(content),kitchen.id)
    }
    this.sql.exec('PRAGMA user_version=1')
  }

  private *legacy(prefix: string) {
    const ids = this.sql.prepare('SELECT id FROM docs WHERE id GLOB ? ORDER BY rowid').all(prefix+'*')
    const read = this.sql.prepare('SELECT value FROM docs WHERE id=?')
    for (const { id } of ids) {
      if (!validId(id,prefix)) continue
      const doc = JSON.parse(String(read.get(id)!.value))
      if (doc.id !== id) throw new Error('旧数据编号不一致，已停止迁移')
      yield doc
    }
  }

  private migrateGatherings() {
    this.sql.exec(`
      CREATE TABLE gathering_members (
        gathering_id TEXT NOT NULL REFERENCES docs(id) DEFERRABLE INITIALLY DEFERRED,
        user_id TEXT NOT NULL REFERENCES users(id), kitchen_id TEXT NOT NULL REFERENCES kitchens(id),
        role TEXT NOT NULL CHECK(role IN ('host','member','guest','pending','declined')),
        answer TEXT CHECK(answer IN ('yes','maybe','no')), name TEXT, avatar TEXT,
        PRIMARY KEY(gathering_id,user_id)
      );
      CREATE INDEX gatherings_for_user ON gathering_members(user_id,role);
      CREATE INDEX participants_by_kitchen ON gathering_members(kitchen_id);
    `)
    const write = this.sql.prepare('UPDATE docs SET value=? WHERE id=?')
    for (const meal of this.legacy('e')) write.run(JSON.stringify(this.saveGathering(meal)),meal.id)
    this.sql.exec('PRAGMA user_version=2')
  }

  // 邀请范围和散席时的合照名单属于请柬与历史，只有实际申请、回复和批准记录表示参与状态。
  saveGathering(meal: Document) {
    const { answers={}, guests={}, requests=[], declined=[], ...content } = meal
    this.sql.prepare('DELETE FROM gathering_members WHERE gathering_id=?').run(meal.id)
    if (meal.cancelled) return content
    const pending = new Map<string, Document>(requests.map((r: Document) => [r.id,r]))
    const ids = new Set([meal.host,...Object.keys(answers),...Object.keys(guests),...pending.keys(),...declined])
    const insert = this.sql.prepare(`INSERT INTO gathering_members
      (gathering_id,user_id,kitchen_id,role,answer,name,avatar) VALUES(?,?,?,?,?,?,?)`)
    for (const uid of ids) {
      const person = guests[uid] || pending.get(uid)
      const role = uid===meal.host ? 'host' : guests[uid] ? 'guest' : pending.has(uid) ? 'pending'
        : declined.includes(uid) ? 'declined' : 'member'
      insert.run(meal.id,uid,meal.kitchen,role,answers[uid] || null,person?.name ?? null,person?String(person.avatar):null)
    }
    return content
  }

  private addParticipant(meal: Document, row: Document, detail: boolean) {
    const id = row.user_id
    if (row.answer) meal.answers[id] = row.answer
    if (row.role === 'guest') meal.guests[id] = {id,name:row.name,avatar:avatar(row.avatar)}
    if (!detail) return
    if (row.role === 'pending') (meal.requests ??= []).push({id,name:row.name,avatar:avatar(row.avatar)})
    if (row.role === 'declined') (meal.declined ??= []).push(id)
  }

  gathering(content: Document) {
    if (content.cancelled) return content
    const meal = {...content, answers:{}, guests:{}}
    for (const row of this.sql.prepare('SELECT * FROM gathering_members WHERE gathering_id=? ORDER BY rowid').iterate(content.id)) {
      this.addParticipant(meal,row,true)
    }
    return meal
  }

  user(id: string): Document | null {
    const row = this.sql.prepare(`SELECT u.nickname,u.avatar,u.status,u.taste,u.avoid,u.has_recorded,u.visits,
      w.wx_nickname FROM users u LEFT JOIN wechat_identities w ON w.user_id=u.id WHERE u.id=?`).get(id)
    if (!row) return null
    const rooms = this.sql.prepare(`SELECT kitchen_id FROM kitchen_members
      WHERE user_id=? AND status='active' ORDER BY joined_at,rowid`).all(id)
    return {
      id, name: row.nickname || row.wx_nickname || (rooms.length ? '小家主人' : ''),
      nickname: row.nickname, wxNickname: row.wx_nickname || '',
      avatar: avatar(row.avatar), taste: row.taste, avoid: row.avoid, disabled: row.status !== 'active',
      hasRecorded: !!row.has_recorded, visits: JSON.parse(String(row.visits)), rooms: rooms.map(r => r.kitchen_id)
    }
  }

  saveUser(user: Document) {
    const now = Date.now()
    this.sql.prepare(`INSERT INTO users(id,nickname,avatar,taste,avoid,status,has_recorded,visits,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET nickname=excluded.nickname,
      avatar=excluded.avatar,taste=excluded.taste,avoid=excluded.avoid,status=excluded.status,
      has_recorded=excluded.has_recorded,visits=excluded.visits,updated_at=excluded.updated_at`)
      .run(user.id,user.nickname ?? user.name ?? '',String(user.avatar ?? 0),user.taste || '',user.avoid || '',
        user.disabled?'disabled':'active',Number(!!user.hasRecorded),JSON.stringify(user.visits || []),now,now)
    if (user.wxNickname !== undefined) {
      const file = typeof user.avatar==='string' ? user.avatar : null
      this.sql.prepare(`UPDATE wechat_identities SET wx_nickname=?,wx_avatar=?,updated_at=?
        WHERE user_id=? AND (wx_nickname<>? OR wx_avatar IS NOT ?)`).run(user.wxNickname,file,now,user.id,user.wxNickname,file)
    }
  }

  kitchen(content: Document): Document {
    const row = this.sql.prepare('SELECT name,owner_id,status FROM kitchens WHERE id=?').get(content.id)
    if (!row) throw new Error('厨房记录不完整')
    const members: Document = {}
    for (const person of this.sql.prepare(`SELECT u.id,coalesce(nullif(u.nickname,''),nullif(w.wx_nickname,''),'小家主人') AS name,
        u.avatar,u.taste,u.avoid,m.role FROM kitchen_members m JOIN users u ON u.id=m.user_id
        LEFT JOIN wechat_identities w ON w.user_id=u.id WHERE m.kitchen_id=? AND m.status='active'
        ORDER BY m.joined_at,m.rowid`).iterate(content.id)) {
      members[String(person.id)] = { ...person, avatar: avatar(person.avatar) }
    }
    const events = new Map<string,Document>()
    for (const event of content.events) {
      event.guests = {}
      event.answers = {}
      events.set(event.id,event)
    }
    for (const person of this.sql.prepare('SELECT * FROM gathering_members WHERE kitchen_id=? ORDER BY rowid').iterate(content.id)) {
      const event = events.get(String(person.gathering_id))
      if (event) this.addParticipant(event,person,false)
    }
    return { ...content, name: row.name, owner: row.owner_id, disabled: row.status !== 'active', members }
  }

  saveKitchen(kitchen: Document) {
    const { id, name, owner, disabled, members, ...content } = kitchen
    if (members[owner]?.role !== 'owner') throw new Error('厨房缺少创建人')
    const now = Date.now()
    this.sql.prepare(`INSERT INTO kitchens(id,name,owner_id,status,created_at,updated_at)
      VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,status=excluded.status,
      updated_at=excluded.updated_at`).run(id,name,owner,disabled?'disabled':'active',now,now)
    const remove = this.sql.prepare("UPDATE kitchen_members SET status='removed' WHERE kitchen_id=? AND user_id=?")
    for (const row of this.sql.prepare("SELECT user_id FROM kitchen_members WHERE kitchen_id=? AND status='active'").all(id)) {
      if (!members[String(row.user_id)]) remove.run(id,row.user_id)
    }
    // 同一邀请码可以转发。仅记录签发人，旧码无法追溯时留空。
    const upsert = this.sql.prepare(`INSERT INTO kitchen_members(kitchen_id,user_id,role,status,joined_at,invited_by)
      VALUES(?,?,?,'active',?,?) ON CONFLICT(kitchen_id,user_id) DO UPDATE SET
      invited_by=CASE WHEN status='active' THEN invited_by ELSE excluded.invited_by END,
      role=excluded.role,status='active',joined_at=CASE WHEN status='active' THEN joined_at ELSE excluded.joined_at END
      WHERE role<>excluded.role OR status<>'active'`)
    for (const uid of Object.keys(members)) {
      upsert.run(id,uid,members[uid].role,now,uid===owner ? null : kitchen.inviteIssuer ?? null)
    }
    const events = content.events.map(({guests,answers,...event}: Document) => event)
    return { id, ...content, events }
  }
}

export function avatar(value: unknown) {
  return /^[0-8]$/.test(String(value)) ? Number(value) : String(value)
}
