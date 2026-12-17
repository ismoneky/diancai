import { Injectable } from '@nestjs/common'
import { avatar } from '../../common/relations'
import { Config } from '../../common/config'
import { DatabaseService } from '../../common/database.service'
import { check, Command, Documents, validId } from '../../common/domain'

@Injectable()
export class UserService {
  constructor(private readonly config: Config, private readonly db: DatabaseService) {}

  // 在登录事务内调用。老账号沿用原先由 appId、openid 计算的编号，防止迁移后重复注册。
  bindWechat(appId: string, openid: string, unionid: string | undefined, legacyId: string, defaultAvatar: number) {
    const sql = this.db.sql
    const bound = sql.prepare('SELECT user_id FROM wechat_identities WHERE app_id=? AND open_id=?').get(appId,openid)
    const uid = String(bound?.user_id || legacyId)
    const now = Date.now()
    sql.prepare(`INSERT INTO users(id,avatar,created_at,updated_at,last_login_at)
      VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET last_login_at=excluded.last_login_at`)
      .run(uid,String(defaultAvatar),now,now,now)
    sql.prepare(`INSERT INTO wechat_identities(user_id,app_id,open_id,union_id,created_at,updated_at)
      VALUES(?,?,?,?,?,?) ON CONFLICT(app_id,open_id) DO UPDATE SET
      union_id=coalesce(excluded.union_id,union_id),updated_at=excluded.updated_at`)
      .run(uid,appId,openid,unionid || null,now,now)
    check(this.enabled(uid), '此账号已停用')
    return uid
  }

  enabled(uid?: string): uid is string {
    if (!uid) return false
    const row = this.db.sql.prepare('SELECT status FROM users WHERE id=?').get(uid)
    return row ? row.status === 'active' : !this.config.production
  }

  isAdmin(uid: string) {
    return this.config.options.admins?.includes(uid) ?? !this.config.production
  }

  overview() {
    const users = this.db.sql.prepare(`SELECT u.id,coalesce(nullif(u.nickname,''),w.wx_nickname,'') AS name,
      u.avatar,u.last_login_at AS lastLoginAt,u.status!='active' AS disabled,w.user_id IS NOT NULL AS wechatBound,
      (SELECT count(*) FROM kitchen_members m WHERE m.user_id=u.id AND m.status='active') AS count
      FROM users u LEFT JOIN wechat_identities w ON w.user_id=u.id`).all()
    const kitchens = this.db.sql.prepare(`SELECT k.id,k.name,k.owner_id AS owner,k.status!='active' AS disabled,
      json_array_length(d.value,'$.recipes') AS recipes,
      (SELECT count(*) FROM kitchen_members m WHERE m.kitchen_id=k.id AND m.status='active') AS count
      FROM kitchens k JOIN docs d ON d.id=k.id`).all()
    return {
      users: users.map(u => ({...u,avatar:avatar(u.avatar),disabled:!!u.disabled,wechatBound:!!u.wechatBound})),
      kitchens: kitchens.map(k => ({...k,disabled:!!k.disabled}))
    }
  }

  async setStatus(db: Documents, uid: string, p: Command) {
    check(validId(p.id,'k') || (validId(p.id,'u') && p.id !== uid && !this.config.options.admins?.includes(p.id)), '不能停用管理员')
    const row = await db.get(p.id)
    check(row && typeof p.disabled === 'boolean', '记录不存在')
    row.disabled = p.disabled
    db.save(row)
    return { ok: true }
  }
}
