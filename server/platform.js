const { check, text, id, recipe, uniqueName } = require('../cloudfunctions/sishi/model')
const { starter } = require('../cloudfunctions/sishi/starter')
const { validId } = require('../cloudfunctions/sishi/actions')

const avatars = Array.from({length:9}, (_,i) => i)
const themes = ['home','garden','hotpot','birthday','moon']
const covers = starter().map(({image,name}) => ({image,name}))
function defaults() {
  return {
    id:'platform', rev:1, categories:['荤菜','素菜','汤羹','主食','甜品','饮品'],
    avatars, themes, online:true, allowCreate:true, notice:'', recipes:starter()
  }
}
function selection(data, allowed, name) {
  check(Array.isArray(data) && data.length && data.every(item => allowed.includes(item)), '请至少保留一个'+name)
  return [...new Set(data)]
}
function changeConfig(config,data) {
  check(config.rev===data?.rev,'配置已更新，请刷新后再试')
  check(Array.isArray(data.categories) && data.categories.length<=24,'最多设置 24 个分类')
  const categories = [...new Set(data.categories.map(c=>text(c,12,'分类')))]
  check(categories.length,'至少保留一个菜品分类')
  Object.assign(config, {
    categories, avatars:selection(data.avatars,avatars,'头像'), themes:selection(data.themes,themes,'主题'),
    online:data.online===true, allowCreate:data.allowCreate===true, notice:text(data.notice,100)
  })
}
function manageLibrary(config,p) {
  const prev = p.recipeId && config.recipes.find(r => r.id===p.recipeId)
  if (p.recipeId) check(prev && prev.rev===p.rev,'菜谱已更新，请重新打开')
  if (p.op==='deletePublic') {
    check(prev,'请选择菜谱')
    config.recipes.splice(config.recipes.indexOf(prev),1)
    return
  }
  const r = recipe(p.data,prev)
  check(!r.category || r.category===prev?.category || config.categories.includes(r.category),'请选择有效的分类')
  uniqueName(config.recipes,r.name,p.recipeId)
  if (prev) Object.assign(prev,r)
  else config.recipes.unshift({...r,id:id('r')})
}

// 只把管理需要的摘要发给平台管理员。餐桌内容仍走对应厨房的可见性检查。
async function platform(db, user, p, isAdmin, protectedAdmin) {
  check(isAdmin(user),'仅限平台管理员')
  const config = db.config
  if (p.op==='overview') {
    const users = [], kitchens = []
    for (const row of db.summaries()) {
      if (row.id[0]==='u') {
        users.push({ id:row.id, name:row.name, avatar:row.avatar, count:row.rooms.length, disabled:!!row.disabled })
      } else {
        kitchens.push({ id:row.id, name:row.name, owner:row.owner, count:Object.keys(row.members).length,
          recipes:row.recipes.length, disabled:!!row.disabled })
      }
    }
    return {users,kitchens}
  }
  if (p.op==='status') {
    check(validId(p.id,'k') || validId(p.id,'u') && p.id!==user && !protectedAdmin(p.id),'不能停用管理员')
    const row = await db.get(p.id)
    check(row && typeof p.disabled==='boolean','记录不存在')
    row.disabled=p.disabled
    db.save(row)
    return {ok:true}
  }
  if (p.op==='settings') changeConfig(config,p.data)
  else if (['savePublic','deletePublic'].includes(p.op)) manageLibrary(config,p)
  else check(false,'未知操作')
  config.rev++
  db.save(config)
  return {config}
}

module.exports = {defaults,platform,covers}
