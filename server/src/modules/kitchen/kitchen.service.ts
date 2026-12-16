import { Injectable } from '@nestjs/common'
import { DatabaseService } from '../../common/database.service'
import { createService, RunCommand } from '../../common/domain'
import { DiaryService } from '../diary/diary.service'
import { UploadService } from '../upload/upload.service'

@Injectable()
export class KitchenService {
  readonly run: RunCommand

  constructor(db: DatabaseService, uploads: UploadService, diary: DiaryService) {
    this.run = createService({
      transaction: db.transaction,
      storeImage: (_key, input) => uploads.store(input),
      deleteImage: file => uploads.remove(file),
      present: (command, result, uid) => diary.present(command, result, uid)
    })
  }
}
