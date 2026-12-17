import { Injectable } from '@nestjs/common'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { unlink } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { Config } from '../../common/config'
import { DatabaseService } from '../../common/database.service'
import { canReadMemories, check, Document } from '../../common/domain'

export type Folder = 'photos' | 'covers' | 'avatars'

@Injectable()
export class UploadService {
  private readonly secret = randomBytes(32)
  constructor(private readonly config: Config, private readonly db: DatabaseService) {
    sharp.concurrency(1)
    sharp.cache({ memory: 32 })
    for (const folder of ['photos', 'covers', 'avatars']) mkdirSync(join(config.dir, folder), { recursive: true })
  }

  private sign(file: string, until: string, ref: string) {
    return createHmac('sha256', this.secret).update([file, until, ref].join('#')).digest('hex')
  }

  url(file: string, ref = '') {
    const until = String(Date.now() + 30 * 60000)
    return file + '?until=' + until + '&sig=' + this.sign(file, until, ref) + (ref ? '&ref=' + ref : '')
  }

  allowed(folder: Folder, name: string, until: unknown, sig: unknown, ref: unknown = '') {
    if (!/^[a-f0-9]{44}\.jpg$/.test(name) || typeof until !== 'string' || !(Number(until) > Date.now())
      || typeof sig !== 'string' || !/^[a-f0-9]{64}$/.test(sig)) return false
    if (typeof ref !== 'string' || (folder === 'photos' ? !/^u[a-f0-9]{18}\.[jp][a-f0-9]{18}$/.test(ref) : ref !== '')) return false
    const file = '/' + folder + '/' + name
    const expected = this.sign(file, until, ref)
    if (!timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return false
    return folder !== 'photos' || this.canReadPhoto(file, ref)
  }

  // 先验签，再复核签发对象此刻的权限。撤邀、退厨或删图后旧地址也不能再读取。
  private canReadPhoto(file: string, ref: string) {
    const [uid, id] = ref.split('.')
    const user = this.db.read(uid)
    const asset = this.db.read(id)
    if (!user || user.disabled || !asset || asset.file !== file) return false
    if (id.startsWith('j')) {
      const k = this.db.read(asset.room)
      return !!k && !k.disabled && !!k.members[uid] && k.diary?.some((row: Document) => row.id === id)
    }
    const meal = this.db.read(asset.meal)
    if (!meal?.memories?.some((row: Document) => row.photo === id)) return false
    const k = this.db.read(meal.kitchen)
    return !!k && !k.disabled && k.events.some((row: Document) => row.id === meal.id) && canReadMemories(k, meal, uid)
  }

  async store(input: Buffer, folder: Folder = 'photos') {
    const name = randomBytes(22).toString('hex') + '.jpg'
    check(input.length <= 6 * 1024 * 1024 && (input[0] === 255 && input[1] === 216 || input[0] === 137 && input[1] === 80),
      '请选择 6 MB 以内的 JPG 或 PNG')
    try {
      const face = folder === 'avatars'
      const size = face ? 256 : 1280
      await sharp(input, { limitInputPixels: face ? 12000000 : 40000000 }).rotate()
        .resize(size, size, { fit: face ? 'cover' : 'inside', withoutEnlargement: true })
        .jpeg({ quality: 83 }).toFile(join(this.config.dir, folder, name))
    } catch {
      check(false, '照片处理失败，请压缩后重试')
    }
    return '/' + folder + '/' + name
  }

  async remove(file: string) {
    if (!/^\/(photos|covers|avatars)\/[a-f0-9]{44}\.jpg$/.test(file)) return
    if (file.startsWith('/avatars/')) {
      // 申请人和散席名单会保留当时的头像。只清理提交后已无引用的文件。
      const key = 'avatar-' + file.slice(9,-4)
      const referenced = this.db.sql.prepare(`SELECT 1 FROM users WHERE avatar=?
        UNION ALL SELECT 1 FROM gathering_members WHERE avatar=?
        UNION ALL SELECT 1 FROM docs WHERE instr(value,?)>0 LIMIT 1`).get(key,key,key)
      if (referenced) return
    }
    await unlink(join(this.config.dir, file))
  }
}
