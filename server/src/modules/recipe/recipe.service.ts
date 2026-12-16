import { Injectable } from '@nestjs/common'
import { basename } from 'node:path'
import { check, Command, Document, id, recipe, starter, uniqueName, uploaded } from '../../common/domain'
import { UploadService } from '../upload/upload.service'

@Injectable()
export class RecipeService {
  readonly covers = starter().map(({ image, name }: Document) => ({ image, name }))
  constructor(private readonly uploads: UploadService) {}

  async saveWithCover(input: Command, save: (p: Command) => Promise<Document>) {
    if (!input.imageData) return save(input)
    check(['savePublic', 'saveRecipe'].includes(input.op) && typeof input.imageData === 'string' && input.data, '无效图片')
    const file = await this.uploads.store(Buffer.from(input.imageData, 'base64'), 'covers')
    try {
      const image = 'cover-' + basename(file, '.jpg')
      return await save({ ...input, data: { ...input.data, image, [uploaded]: true } })
    } catch (err) {
      await this.uploads.remove(file).catch(() => {})
      throw err
    }
  }

  updateLibrary(config: Document, p: Command) {
    const prev = p.recipeId && config.recipes.find((r: Document) => r.id === p.recipeId)
    if (p.recipeId) check(prev && prev.rev === p.rev, '菜谱已更新，请重新打开')
    if (p.op === 'deletePublic') {
      check(prev, '请选择菜谱')
      config.recipes.splice(config.recipes.indexOf(prev), 1)
      return
    }
    const r = recipe(p.data, prev)
    check(!r.category || r.category === prev?.category || config.categories.includes(r.category), '分类不可用')
    uniqueName(config.recipes, r.name, p.recipeId)
    if (prev) Object.assign(prev, r)
    else config.recipes.unshift({ ...r, id: id('r') })
  }
}
