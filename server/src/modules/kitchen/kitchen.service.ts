import { Injectable } from '@nestjs/common'
import { DatabaseService } from '../../common/database.service'
import { basename } from 'node:path'
import { check, createService, RunCommand, uploaded } from '../../common/domain'
import { DiaryService } from '../diary/diary.service'
import { UploadService } from '../upload/upload.service'

@Injectable()
export class KitchenService {
  readonly run: RunCommand

  constructor(db: DatabaseService, uploads: UploadService, diary: DiaryService) {
    const execute = createService({
      transaction: db.transaction,
      storeImage: (_key, input) => uploads.store(input),
      deleteImage: file => uploads.remove(file),
      present: (command, result, uid) => diary.present(command, result, uid)
    })
    this.run = async (uid, p, workspace) => {
      const field = p?.op === 'profile' ? 'data' : 'profile'
      const data = p?.[field]
      if (!data?.avatarData) return execute(uid,p,workspace)
      check(!workspace && ['profile','join','createKitchen','requestSeat'].includes(p.op),'不支持上传头像')
      check(typeof data.avatarData === 'string' && data.avatarData.length <= 700000,'请换一张较小的头像')
      const file = await uploads.store(Buffer.from(data.avatarData,'base64'),'avatars')
      const avatar = 'avatar-' + basename(file,'.jpg')
      let used = false
      try {
        const input = { ...data, [uploaded]: () => { used = true; return avatar } }
        const result = await execute(uid,{...p,[field]: input},workspace)
        if (!used) await uploads.remove(file).catch(() => {})
        return result
      } catch (err) {
        await uploads.remove(file).catch(() => {})
        throw err
      }
    }
  }
}
