const { validId, check, id, text, recipe, isFamily, cleanName, visible, going, details, newDish, uniqueName } = require('./model')
const { get, toggle } = require('./lists')
const { shopping, parse } = require('./shopping')
const { canWriteMemory } = require('./diary')
const { reviewSeat, releaseAssignments } = require('./guests')

const mealOperations = new Set([
  'editMeal','cancelMeal','respond','addDish','removeDish','fan','editDish','collect','selectDish',
  'claim','assign','stage','purchase','addItem','removeItem','remember','forget','publicMemory','rate','reviewSeat','removeGuest'
])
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
    case 'reviewSeat':
    case 'removeGuest':
      reviewSeat(k,e,uid,p)
      break
    case 'editMeal': {
      check(host && active)
      const changes=p.data
      check(changes && typeof changes==='object' && !Array.isArray(changes),'请填写请柬')
      if ('scope' in changes || 'invited' in changes) {
        check(uid===e.host,'只有发起人能修改邀请范围和名单')
      }
      // 点菜、回应等会更新小聚版本，只有请柬内容及受邀名单共用这一版本。
      check(p.inviteRev===(e.inviteRev ?? 1),'请柬已更新，请重新打开')
      details(k,e,{...e,...changes})
      e.inviteRev=p.inviteRev+1
      check(visible(k,e,uid),'请将自己保留在受邀人中，或请发起人修改')
      for (const id of Object.keys(e.guests || {})) {
        if (k.members[id]) delete e.guests[id]
      }
      for (const id of Object.keys(e.answers)) {
        if (visible(k,e,id)) continue
        delete e.answers[id]
        releaseAssignments(e,id)
      }
      break
    }
    case 'respond':
      check(active && uid !== e.host && ['yes','maybe','no'].includes(p.answer))
      e.answers[uid] = p.answer
      if (p.answer !== 'yes') releaseAssignments(e,uid)
      break
    case 'addDish': {
      canPlan()
      let r, from = '', origin = '', shareable = true
      if (p.recipeId) {
        check(validId(p.from,'k'))
        const source = p.from === k.id ? k : await db.get(p.from)
        check(source && !source.disabled && (source.id===k.id ? present : isFamily(source,uid)))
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
      const copy = { ...recipe(d,d), name, id:id('r'), rev:1, by:uid, credit:d.from || e.guests?.[d.author]?.name || k.members[d.author]?.name || '' }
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
      if (e.stage==='done') {
        e.attendees=Object.fromEntries(people.map(id=>{
          const {name,avatar}=k.members[id] || e.guests[id]
          return [id,{id,name,avatar}]
        }))
        delete e.guestPass
        delete e.requests
        delete e.declined
      }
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
      check(canWriteMemory(k,e,uid),'仅赴约人可以在小聚当天或结束后记录')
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
      check(host || memory.author === uid)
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
module.exports = { mealOperations, changeMeal }
