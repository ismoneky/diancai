import { Injectable } from '@nestjs/common'
import { Document } from '../../common/domain'
import { UploadService } from '../upload/upload.service'

type Dish = { image?: string }
type GatheringView = {
  recipes?: Dish[]
  kitchen?: { recipes?: Dish[], events?: Array<{ menu?: Dish[] }> }
  meal?: { dishes?: Dish[] }
  config?: { recipes?: Dish[] }
}

/** 小聚菜单保留点菜时的封面，不能只对当前菜谱库签名。 */
@Injectable()
export class GatheringService {
  constructor(private readonly uploads: UploadService) {}

  withCovers(result: GatheringView & Document) {
    const coverURLs: Record<string, string> = {}
    const lists = [result.recipes, result.kitchen?.recipes, result.meal?.dishes, result.config?.recipes]
    for (const event of result.kitchen?.events || []) lists.push(event.menu)
    for (const list of lists) for (const { image } of list || []) {
      if (image && /^cover-[0-9a-f]{44}$/.test(image) && !coverURLs[image]) {
        coverURLs[image] = this.uploads.url('/covers/' + image.slice(6) + '.jpg')
      }
    }
    return { ...result, coverURLs }
  }
}
