import { Injectable } from '@nestjs/common'
import { history, snapshot } from '../../backup'
import { Config } from '../../common/config'
import { DatabaseService } from '../../common/database.service'
import { check, Command, Document, text } from '../../common/domain'
import { KitchenService } from '../kitchen/kitchen.service'
import { RecipeService } from '../recipe/recipe.service'
import { UserService } from '../user/user.service'

const workspaceOps = new Set(['state','member','rotate','rename','saveRecipe','deleteRecipe','batchRecipes',
  'search','lookup','collect','editDish','purchase','stage'])

function selection(values: unknown[], allowed: unknown[], name: string) {
  check(Array.isArray(values) && values.length && values.every(v => allowed.includes(v)), '请至少保留一个' + name)
  return [...new Set(values)]
}

function changeConfig(config: Document, data: Document) {
  check(config.rev === data?.rev, '配置已更新，请刷新后再试')
  check(Array.isArray(data.categories) && data.categories.length <= 24, '最多设置 24 个分类')
  const categories = [...new Set(data.categories.map((c: string) => text(c, 12, '分类')))]
  check(categories.length, '至少保留一个菜品分类')
  Object.assign(config, {
    categories, avatars: selection(data.avatars, [0,1,2,3,4,5,6,7,8], '头像'),
    themes: selection(data.themes, ['home','garden','hotpot','birthday','moon'], '主题'),
    online: data.online === true, allowCreate: data.allowCreate === true, notice: text(data.notice, 100)
  })
}

@Injectable()
export class AdminService {
  private backingUp = false
  constructor(
    private readonly config: Config, private readonly db: DatabaseService, private readonly users: UserService,
    private readonly kitchen: KitchenService, private readonly recipes: RecipeService
  ) {}

  async execute(uid: string, p: Command) {
    check(typeof p?.op === 'string', '无效请求')
    const manager = this.users.isAdmin(uid)
    if (p.op === 'init') {
      const state = await this.kitchen.run(uid, { op: 'state', room: p.room }, true)
      return { ...state, platform: manager, covers: this.recipes.covers, config: this.db.read('platform') }
    }
    if (workspaceOps.has(p.op)) {
      check(p.room, '请选择厨房')
      if (p.imageData) await this.kitchen.run(uid, { op: 'access', room: p.room }, true)
      return this.recipes.saveWithCover(p, command => this.kitchen.run(uid, command, true))
    }
    check(manager, '仅限平台管理员')
    if (p.op === 'backup' || p.op === 'history') {
      if (p.op === 'backup') {
        check(!this.backingUp, '正在备份中')
        this.backingUp = true
        try { await snapshot(this.config.dir) } finally { this.backingUp = false }
      }
      return history(this.config.dir)
    }
    return this.recipes.saveWithCover(p, command => this.platform(uid, command))
  }

  private platform(uid: string, p: Command) {
    return this.db.transaction(async db => {
      const config = db.config
      switch (p.op) {
        case 'overview': return this.users.overview(db)
        case 'status': return this.users.setStatus(db, uid, p)
        case 'settings': changeConfig(config, p.data); break
        case 'savePublic':
        case 'deletePublic': this.recipes.updateLibrary(config, p); break
        default: check(false, '未知操作')
      }
      config.rev++
      db.save(config)
      return { config }
    })
  }
}
