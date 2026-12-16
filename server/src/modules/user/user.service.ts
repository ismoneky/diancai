import { Injectable } from '@nestjs/common'
import { Config } from '../../common/config'
import { DatabaseService } from '../../common/database.service'
import { check, Command, Documents, validId } from '../../common/domain'

@Injectable()
export class UserService {
  constructor(private readonly config: Config, private readonly db: DatabaseService) {}

  enabled(uid?: string): uid is string {
    return !!uid && !this.db.sql.prepare("SELECT json_extract(value, '$.disabled') AS disabled FROM docs WHERE id=?").get(uid)?.disabled
  }

  isAdmin(uid: string) {
    return this.config.options.admins?.includes(uid) ?? !this.config.production
  }

  overview(db: Documents) {
    const users = [], kitchens = []
    for (const row of db.summaries()) {
      if (row.id[0] === 'u') {
        users.push({ id: row.id, name: row.name, avatar: row.avatar, count: row.rooms.length, disabled: !!row.disabled })
      } else {
        kitchens.push({ id: row.id, name: row.name, owner: row.owner, count: Object.keys(row.members).length,
          recipes: row.recipes.length, disabled: !!row.disabled })
      }
    }
    return { users, kitchens }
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
