const {
  id, token, check, text, profile, kitchen, addMember, isFamily, cleanName, has, recipe, uniqueName,
  visible, going, indexMeal, newMeal, details, newDish, kitchenView, mealView
} = require('./model')
const { shopping, parse } = require('./shopping')

const mealOperations = new Set([
  'editMeal','cancelMeal','respond','addDish','removeDish','fan','editDish','collect','selectDish',
  'claim','assign','stage','purchase','addItem','removeItem','remember','forget','publicMemory','rate'
])
const validId = (value, type) => typeof value === 'string' && value[0] === type && /^[a-z][a-f0-9]{18}$/.test(value)
const member = (k,uid) => typeof uid === 'string' && has(k.members,uid)
const get = (list, key) => {
  const target = list.find(r => r.id === key)
  check(target, '内容已变更，请刷新')
  return target
}
function toggle(array, value) {
  const at = array.indexOf(value)
  if (at < 0) array.push(value)
  else array.splice(at,1)
}

async function changeMeal(db,k,e,uid,p) {
  const manager = isFamily(k,uid)
  const host = manager || e.host === uid
  const people = going(k,e)
  const present = people.includes(uid)
  const active = e.stage !== 'done'
  const editable = e.stage === 'open'
  const dish = () => get(e.dishes,p.dish)
  const canPlan = () => check(present && editable, '请先赴约，并在定菜单前点菜')
  switch(p.op) {
    case 'editMeal': {
      check(host && active)
      details(k,e,p.data)
      check(visible(k,e,uid),'请将自己保留在受邀人中，或请发起人修改')
      const next = Object.fromEntries(Object.entries(e.answers).filter(([u]) => visible(k,e,u)))
      e.answers = next
      for (const d of e.dishes) {
        if (next[d.cook] !== 'yes') { d.cook = ''; d.bring = false }
        d.fans = d.fans.filter(u=>next[u]==='yes')
      }
      break
    }
    case 'respond':
      check(active && uid !== e.host && ['yes','maybe','no'].includes(p.answer))
      e.answers[uid] = p.answer
      if (p.answer !== 'yes') {
        for (const d of e.dishes) {
          if (d.cook === uid) { d.cook = ''; d.bring = false }
          d.fans = d.fans.filter(u => u !== uid)
        }
      }
      break
    case 'addDish': {
      canPlan()
      let r, from = '', origin = '', shareable = true
      if (p.recipeId) {
        check(validId(p.from,'k'))
        const source = p.from === k.id ? k : await db.get(p.from)
        check(source && !source.disabled && member(source,uid) && (source.id === k.id || isFamily(source,uid)))
        r = get(source.recipes,p.recipeId)
        from = source.name
        origin = source.id
        shareable = source.id === k.id || p.allowSave === true
      } else r = recipe(p.data)
      const same = e.dishes.find(d => cleanName(d.name) === cleanName(r.name))
      if (same) {
        if (!same.fans.includes(uid)) same.fans.push(uid)
        return '已合并到同一道菜'
      }
      check(e.dishes.length < 60, '每桌最多 60 道菜')
      e.dishes.push(newDish(r, uid, { from, origin, shareable, cook: p.cook ? uid : '', bring: !!(p.cook && p.bring),
        preference:text(p.preference,60) }))
      break
    }
    case 'removeDish': {
      const d = dish()
      check(editable && (host || (d.author === uid && d.fans.every(u => u === uid))))
      e.dishes = e.dishes.filter(x => x.id !== d.id)
      break
    }
    case 'fan':
      canPlan()
      toggle(dish().fans,uid)
      break
    case 'editDish': {
      const d = dish()
      check(active && (uid === k.owner || d.author === uid), '只有点菜人和厨房创建人可以编辑')
      check(p.rev === d.rev, '这份菜谱已更新，请重新打开再编辑')
      const updated = recipe(p.data,d)
      uniqueName(e.dishes,updated.name,d.id)
      Object.assign(d,updated)
      break
    }
    case 'collect': {
      const d = dish()
      check(k.owner === uid && d.shareable, '只有创建人可收录已获许可的菜谱')
      check(!d.collected, '已经收进厨房了')
      const name = text(p.name,32,'菜名')
      uniqueName(k.recipes,name)
      const copy = { ...recipe(d,d), name, id:id('r'), rev:1, by:uid, credit:d.from || k.members[d.author]?.name || '' }
      k.recipes.unshift(copy)
      d.collected = copy.id
      break
    }
    case 'selectDish':
      check(host && editable)
      dish().selected = !!p.selected
      break
    case 'claim':
    case 'assign': {
      const d = dish()
      check(active && d.selected)
      if (p.op === 'claim') {
        check(present && (!d.cook || d.cook === uid), '这道菜已经有人认领了')
        d.cook = p.release ? '' : uid
      } else {
        check(host && (people.includes(p.cook) || p.cook === ''))
        d.cook = p.cook
      }
      d.bring = !!(d.cook && p.bring)
      break
    }
    case 'stage': {
      check(host)
      const next = { open:['fixed'], fixed:['open','done'], done:[] }
      check(next[e.stage].includes(p.stage),'小聚状态已变化，请刷新')
      if (p.stage === 'fixed') check(e.dishes.some(d => d.selected),'请先选好至少一道菜')
      e.stage = p.stage
      break
    }
    case 'purchase': {
      check(present && active)
      const line = shopping(k,e).find(i => i.key === p.key)
      check(line,'清单已更新，请刷新')
      if (p.owner) check(people.includes(p.owner))
      e.shopping[line.key] = { owner: p.owner || line.owner, done: typeof p.done === 'boolean' ? p.done : line.done }
      break
    }
    case 'addItem': {
      check(active && present)
      const value = text(p.text,64,'采购项')
      check(parse(value) && e.extra.length < 100, '请填写有效的食材或用品')
      e.extra.push({ id:id('i'), text:value, author:uid })
      break
    }
    case 'removeItem':
      check(active && present && (host || get(e.extra,p.item).author === uid))
      e.extra = e.extra.filter(t => t.id !== p.item)
      break
    case 'remember': {
      check(present && !active)
      const photo = text(p.photo,100)
      if (photo) {
        check(validId(photo,'p'))
        const asset = await db.get(photo)
        check(asset && asset.uid === uid && asset.meal === e.id && asset.file)
        check(!e.memories.some(m=>m.photo===photo),'照片已发布')
      }
      const body = text(p.text,300)
      check(body || photo, '写句话，或分享一张照片吧')
      e.memories.unshift({ id:id('n'), author:uid, photo, text:body, at:Date.now() })
      break
    }
    case 'forget': {
      const memory = get(e.memories,p.item)
      check(!active && (host || memory.author === uid))
      e.memories = e.memories.filter(t => t.id !== p.item)
      if (memory.photo && !e.memories.some(m=>m.photo===memory.photo)) {
        const asset=await db.get(memory.photo)
        if (asset?.meal===e.id && asset.file) {
          db.removed.push(asset.file)
          db.save({id:asset.id,removed:true})
        }
      }
      break
    }
    case 'publicMemory':
      check(!active && host && present)
      e.published = !!p.published
      break
    case 'rate':
      check(present && !active && Number.isInteger(p.stars) && p.stars >= 1 && p.stars <= 5)
      e.rating[uid] = p.stars
      break
    default: check(false,'暂不支持这项操作')
  }
}

// The same commands run inside a document transaction in WeChat and a local SQLite transaction in preview.
async function execute(db, uid, p, workspace = false) {
  const config = db.config
  check(validId(uid, 'u') && typeof p?.op === 'string')
  let user = await db.get(uid)
  check(!user?.disabled,'此账号已停用')
  if (!user) {
    user = { id:uid, name:'', avatar:config?.avatars[0] ?? 0, taste:'', avoid:'', rooms:[] }
    if (db.seed && !p.invitation) await db.seed(db,user)
    db.save(user)
  }
  const rooms = []
  for (const rid of user.rooms) {
    const room = await db.get(rid)
    if (room && !room.disabled && member(room,uid) && (!workspace || room.owner===uid)) rooms.push(room)
  }
  let k = rooms.find(r => r.id === p.room) || (p.room ? null : rooms[0])
  if (workspace && p.room) check(k,'仅厨房创建人可以管理这个厨房')
  let e = null
  let message = ''
  if (p.op === 'profile') {
    const input = profile(p.data)
    check(!config || input.avatar===user.avatar || config.avatars.includes(input.avatar),'请选择可用头像')
    Object.assign(user,input)
    db.save(user)
    for (const r of rooms) {
      Object.assign(r.members[uid],profile(user))
      db.save(r)
    }
  } else if (p.op === 'createKitchen') {
    check(user.name,'请先设置昵称')
    check(config?.allowCreate!==false,'暂时不能新建厨房')
    k = kitchen(user,p.name,!!p.starter && !config)
    if (config && p.starter) k.recipes = config.recipes.map(r=>({...r, id:id('r'), rev:1}))
    rooms.push(k)
    db.save(user)
    db.save(k)
  } else if (p.op === 'join' || p.op === 'previewJoin') {
    const [rid,code] = String(p.invitation).trim().split('.')
    check(validId(rid,'k') && !!code, '邀请码格式不对')
    const target = await db.get(rid)
    check(target && !target.disabled && target.invite === code, '邀请不存在或已失效')
    if (p.op === 'previewJoin') return { room:target.id, name:target.name, joined:member(target,uid), me:user }
    check(user.name,'请先设置昵称')
    k = target
    if (!member(k,uid)) {
      addMember(k,user)
      rooms.push(k)
      db.save(user)
      db.save(k)
    }
  } else if (p.op === 'state' && !p.meal) {
    if (!k) k = rooms[0]
  } else {
    check(k && member(k,uid),'请先加入这个厨房')
    const manager = isFamily(k,uid)
    if (p.meal) {
      check(validId(p.meal,'e'))
      e = await db.get(p.meal)
      check(e && e.kitchen === k.id && k.events.some(item => item.id === e.id) && visible(k,e,uid),'这次小聚不存在或你尚未受邀')
    }
    if (p.op === 'access') {
      check(!p.online || config?.online!==false,'管理员已关闭联网菜谱')
      return { ok:true }
    }
    if (config && ['createMeal','editMeal'].includes(p.op)) {
      check(config.themes.includes(p.data?.theme || 'garden') || (p.op==='editMeal' && p.data?.theme===e?.theme),'请选择可用主题')
    }
    if (p.op === 'recipes') return { recipes:k.recipes }
    if (p.op === 'createMeal') {
      check(manager)
      e = newMeal(k,uid,p.data)
    } else if (mealOperations.has(p.op)) {
      check(e,'请先选择一次小聚')
      if (p.op === 'cancelMeal') {
        check((manager || e.host === uid) && e.stage !== 'done')
        k.events = k.events.filter(item => item.id !== e.id)
        db.save({ id:e.id, cancelled:true })
        e = null
      } else {
        message = await changeMeal(db,k,e,uid,p) || ''
      }
    } else if (p.op === 'rename') {
      check(manager)
      k.name = text(p.name,16,'厨房名称')
    } else if (p.op === 'rotate') {
      check(manager)
      k.invite = token()
    } else if (p.op === 'member') {
      check(k.owner === uid && member(k,p.uid) && p.uid !== uid)
      check(['family','friend','remove'].includes(p.role))
      if (p.role === 'remove') {
        const other = await db.get(p.uid)
        other.rooms = other.rooms.filter(r => r !== k.id)
        db.save(other)
        delete k.members[p.uid]
        k.invite = token()
      } else k.members[p.uid].role = p.role
    } else if (p.op === 'batchRecipes') {
      check(manager)
      check(Array.isArray(p.items) && p.items.length && p.items.length<=60,'每次可导入 1 到 60 道菜')
      const rows=[]
      for (const data of p.items) {
        const r=recipe(data)
        check(!config || !r.category || config.categories.includes(r.category),'分类不可用')
        uniqueName(k.recipes,r.name)
        uniqueName(rows,r.name)
        rows.push({...r,id:id('r'),by:uid})
      }
      k.recipes.unshift(...rows)
    } else if (p.op === 'saveRecipe') {
      check(manager)
      const prev = p.recipeId && get(k.recipes,p.recipeId)
      if (prev) check(prev.rev === p.rev, '菜谱已更新，请重新打开')
      const r = recipe(p.data,prev,config?.recipes)
      check(!config || !r.category || r.category===prev?.category || config.categories.includes(r.category),'分类不可用')
      uniqueName(k.recipes,r.name,p.recipeId)
      if (prev) Object.assign(prev,r)
      else k.recipes.unshift({ ...r, id:id('r'), by:uid })
    } else if (p.op === 'deleteRecipe') {
      check(manager)
      if (p.rev!==undefined) check(get(k.recipes,p.recipeId).rev===p.rev,'菜谱已更新，请重新打开')
      k.recipes = k.recipes.filter(r => r.id !== p.recipeId)
    } else if (p.op === 'wish') {
      const name = text(p.name,32,'想吃的菜')
      const w = k.wishes.find(w => cleanName(w.name) === cleanName(name))
      if (w) {
        if (!w.fans.includes(uid)) w.fans.push(uid)
        message = '已记在同一个愿望里'
      } else k.wishes.unshift({ id:id('w'), author:uid, name, note:text(p.note,80), fans:[uid], at:Date.now() })
    } else if (p.op === 'followWish') {
      const w = get(k.wishes,p.item)
      toggle(w.fans,uid)
      if (!w.fans.length) k.wishes = k.wishes.filter(x => x !== w)
    } else if (p.op === 'deleteWish') {
      check(manager || get(k.wishes,p.item).author === uid)
      k.wishes = k.wishes.filter(w => w.id !== p.item)
    } else if (p.op === 'authorizePhoto') {
      check(e && going(k,e).includes(uid) && e.stage === 'done')
      return { ok:true }
    } else if (p.op === 'photos') {
      check(e && (e.published || going(k,e).includes(uid)))
      const assets = {}
      for (const item of e.memories) {
        if (item.photo) {
          const photo = await db.get(item.photo)
          if (photo?.meal === e.id) assets[item.photo] = photo.file
        }
      }
      return { assets }
    } else if (p.op !== 'state') check(false,'未知操作')

    if (p.op !== 'state') {
      if (e && (mealOperations.has(p.op) || p.op === 'createMeal')) {
        indexMeal(k,e)
        db.save(e)
      }
      db.save(k)
    }
  }
  return {
    ...(config ? {settings:{avatars:config.avatars,themes:config.themes,online:config.online,
      categories:config.categories, allowCreate:config.allowCreate,notice:config.notice}} : {}),
    me: workspace ? {id:uid,name:user.name,avatar:user.avatar} : user, rooms:rooms.map(r => ({ id:r.id, name:r.name, role:r.members[uid].role })),
    kitchen:k ? kitchenView(k,uid) : null,
    meal:e ? { ...mealView(k,e,uid), list:shopping(k,e) } : null, message
  }
}
module.exports = { execute, validId }
