import { Injectable } from '@nestjs/common'
import { Command, Document } from '../../common/domain'
import { UploadService } from '../upload/upload.service'

/** 服务端将已获准读取的日记文件转换成临时地址，客户端只收到正文和地址。 */
@Injectable()
export class DiaryService {
  constructor(private readonly uploads: UploadService) {}

  present(command: Command, result: Document, uid: string): Document {
    // 小聚在日记中以小聚 ID 为键，签名仍关联实际的照片记录。
    const files: Record<string, string> = result.assets
    const photos = Object.fromEntries(Object.entries(files).map(([id, file]) =>
      [id, this.uploads.url(file, uid + '.' + (result.photoIds?.[id] || id))]))
    return command.op === 'diaryPage' ? { entries: result.entries, photos } : { photos }
  }
}
