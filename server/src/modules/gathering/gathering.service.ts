import { Injectable } from '@nestjs/common'
import { Document } from '../../common/domain'
import { UploadService } from '../upload/upload.service'

type Dish = { image?: string }
type People = Record<string, { avatar: number | string }>
type GatheringView = {
  recipes?: Dish[]
  kitchen?: { recipes?: Dish[], members?: People, events?: Array<{ menu?: Dish[], guests?: People }> }
  meal?: { dishes?: Dish[], guests?: People, attendees?: People, requests?: Document[] }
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
    // 只签发已通过可见性检查的人员头像，客户端不能用任意文件编号换取地址。
    const people = [result.me, result.profile, ...Object.values(result.kitchen?.members || {}),
      ...Object.values(result.meal?.guests || {}), ...Object.values(result.meal?.attendees || {}),
      ...(result.meal?.requests || []), ...(result.users || [])]
    for (const event of result.kitchen?.events || []) people.push(...Object.values(event.guests || {}))
    for (const person of people) {
      const key = person?.avatar
      if (/^avatar-[a-f0-9]{44}$/.test(key) && !coverURLs[key]) {
        coverURLs[key] = this.uploads.url('/avatars/' + key.slice(7) + '.jpg')
      }
    }
    return { ...result, coverURLs }
  }
}
