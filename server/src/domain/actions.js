const { validId, id, token, check, text, profile, needsProfile, updateProfile, kitchen, addMember, isFamily, cleanName, has, recipe, uniqueName, visible, canReadMemories, indexMeal, newMeal, kitchenView, mealView } = require('./model')
const { get, toggle } = require('./lists')
const { shopping } = require('./shopping')
const { writeEntry, readEntries, canWriteMemory } = require('./diary')
const { guestCard, checkGuest, guestView, myVisits, updateVisits, removeMemberSeats } = require('./guests')
const { mealOperations, changeMeal } = require('./gathering')

const member = (k,uid) => typeof uid === 'string' && has(k.members,uid)

async function execute(db, uid, p, workspace = false, newFile = '') {
  const config = db.config
  check(validId(uid, 'u') && typeof p?.op === 'string')
  let user = await db.get(uid)
  check(!user?.disabled,'此账号已停用')
  if (!user) {
    user = { id:uid, name:'', avatar:config?.avatars[0] ?? 0, taste:'', avoid:'', rooms:[] }
    if (db.seed && !p.invitation && !p.pass) await db.seed(db,user)
    db.save(user)
  }
  if (p.op==='visits' && !workspace) return myVisits(db,user)
  if (p.op==='guestCard' || p.op==='requestSeat') {
    check(!workspace && validId(p.room,'k') && validId(p.meal,'e'),'请柬已失效')
    return guestCard(db,user,p)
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
  function saveProfile(data) {
    updateProfile(db,user,data)
    for (const r of rooms) {
      Object.assign(r.members[uid],profile(user))
      db.save(r)
    }
  }
  if (p.op === 'profile') {
    saveProfile(p.data)
  } else if (p.op === 'createKitchen') {
    if (needsProfile(user) && p.profile) saveProfile(p.profile)
    check(user.name,'请先设置昵称')
    check(config?.allowCreate!==false,'暂时不能新建厨房')
    k = kitchen(user,p.name,!!p.starter && !config)
    if (config && p.starter) k.recipes = config.recipes.map(r=>({...r, id:id('r'), rev:1}))
    rooms.push(k)
    db.save(user)
    db.save(k)
  } else if (p.op === 'join' || p.op === 'previewJoin') {
    check(typeof p.invitation==='string' && p.invitation.trim().split('.').length===2,'邀请码格式不对')
    const [rid,code] = p.invitation.trim().split('.')
    check(validId(rid,'k') && !!code, '邀请码格式不对')
    const target = await db.get(rid)
    check(target && !target.disabled && target.invite === code, '邀请不存在或已失效')
    if (p.op === 'previewJoin') return { room:target.id, name:target.name, joined:member(target,uid) }
    k = target
    if (!member(k,uid)) {
      if (needsProfile(user) && p.profile) saveProfile(p.profile)
      check(!needsProfile(user),'请先设置昵称')
      addMember(k,user)
      await updateVisits(db,k,user)
      rooms.push(k)
      db.save(user)
      db.save(k)
    }
  } else if (p.op === 'state' && !p.meal) {
    // 缓存只表示偏好。旧账号或其他环境的厨房不能阻止新用户首次进入。
    if (!p.room && p.preferredRoom) k = rooms.find(r=>r.id===p.preferredRoom) || rooms[0]
    if (!k) k = rooms[0]
    // 只为主动打开日记的新用户准备个人厨房。请柬、入厨链接、工作台不触发。
    if (p.diaryHome && !workspace && !p.room && !p.invitation && !user.rooms.length && config?.allowCreate!==false) {
      if (!user.name) {
        user.name='小家主人'
        user.nickname=''
      }
      k = kitchen(user,'我的小家',!config)
      if (config) k.recipes=config.recipes.map(r=>({...r,id:id('r'),rev:1}))
      rooms.push(k)
      db.save(k)
      db.save(user)
    }
  } else {
    if (!k && p.meal && !workspace && validId(p.room,'k') && validId(p.meal,'e')) {
      k=await db.get(p.room)
      e=await db.get(p.meal)
      checkGuest(k,e,uid,p)
    }
    check(k && (member(k,uid) || e),'请先加入这个厨房')
    const manager = isFamily(k,uid)
    if (p.meal) {
      check(validId(p.meal,'e'))
      e = e || await db.get(p.meal)
      check(e && e.kitchen === k.id && k.events.some(item => item.id === e.id) && visible(k,e,uid),'这次小聚不存在或你尚未受邀')
      // 旧版未散席的小聚第一次由发起人打开时补发独立请柬。
      if (p.op==='state' && uid===e.host && e.stage!=='done' && e.guestPass===undefined) {
        e.guestPass=token()
        db.save(e)
      }
    }
    if (p.op === 'access') {
      check(!p.online || config?.online!==false,'管理员已关闭联网菜谱')
      return { ok:true }
    }
    if (config && (p.op==='createMeal' || (p.op==='editMeal' && p.data?.theme!==undefined))) {
      check(config.themes.includes(p.data?.theme || 'garden') || (p.op==='editMeal' && p.data?.theme===e?.theme),'请选择可用主题')
    }
    if (p.op === 'recipes') return { recipes:k.recipes }
    if (p.op === 'diaryPage') return readEntries(db,k,uid,p.ids)
    if (p.op === 'record' || p.op === 'deleteRecord') {
      check(!p.meal)
      await writeEntry(db,k,uid,p,newFile)
    } else if (p.op === 'createMeal') {
      check(manager)
      e = newMeal(k,uid,p.data)
    } else if (mealOperations.has(p.op)) {
      check(e,'请先选择一次小聚')
      if (p.op === 'cancelMeal') {
        check((manager || e.host === uid) && e.stage !== 'done')
        check(!e.memories.length,'这次小聚已有回忆，请先移除回忆再取消')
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
      k.inviteIssuer = uid
    } else if (p.op === 'member') {
      check(k.owner === uid && member(k,p.uid) && p.uid !== uid)
      check(['family','friend','remove'].includes(p.role))
      if (p.role === 'remove') {
        const other = await db.get(p.uid)
        other.rooms = other.rooms.filter(r => r !== k.id)
        delete k.members[p.uid]
        await removeMemberSeats(db,k,other)
        db.save(other)
        k.invite = token()
        k.inviteIssuer = uid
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
      check(Number.isInteger(p.rev) && get(k.recipes,p.recipeId).rev===p.rev,'菜谱已更新，请重新打开')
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
      check(e && canWriteMemory(k,e,uid))
      return { ok:true }
    } else if (p.op === 'photos') {
      check(canReadMemories(k,e,uid))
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
  const firstRecord = (p.op==='record' || p.op==='remember') && !user.hasRecorded
  if (firstRecord) {
    user.hasRecorded=true
    db.save(user)
  }
  const guest=k && !member(k,uid)
  const view=e && mealView(k,e,uid)
  const {name,avatar,visits,taste,avoid,hasRecorded,nickname,wxNickname}=user
  const account={id:uid,name,avatar,taste,avoid,hasRecorded,nickname,wxNickname,rooms:user.rooms,needsProfile:needsProfile(user)}
  return {
    firstRecord,
    ...(config ? {settings:{avatars:config.avatars,themes:config.themes,online:config.online,
      categories:config.categories, allowCreate:config.allowCreate,notice:config.notice}} : {}),
    me: workspace ? {id:uid,name:user.name,avatar:user.avatar} : {...account,hasVisits:!!visits?.length},
    rooms:rooms.map(r => ({ id:r.id, name:r.name, role:r.members[uid].role })),
    ...(guest ? guestView(k,view,uid) : {
      kitchen:k ? kitchenView(k,uid) : null,
      meal:e ? { ...view, list:shopping(k,e) } : null
    }),
    message
  }
}
module.exports = { execute }
