const { id, token } = require('./identifiers')
const { starter } = require('./starter')
const validId = (value, type) => typeof value === 'string' && value[0] === type && /^[a-z][a-f0-9]{18}$/.test(value)
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key)
const photos = new Set(starter().map(r => r.image))
const cleanName = name => name.replace(/\s/g, '').toLowerCase()
function check(condition, message = '你没有这项操作权限') {
  if (!condition) throw Object.assign(new Error(message), { safe: true })
}
function text(value, limit, label = '') {
  if (value == null) value = ''
  check(typeof value === 'string' && value.trim().length <= limit, (label || '内容') + '最多 ' + limit + ' 字')
  if (label) check(value.trim(), '请填写' + label)
  return value.trim()
}
function profile(u) {
  return { name: text(u.name, 15, '昵称'), avatar: u.avatar,
    taste: text(u.taste, 80), avoid: text(u.avoid, 80) }
}
// 仅服务端能附加这个标记，不能通过请求中的字符串指定其他用户的文件。
const uploaded = Symbol('uploaded')
const needsProfile = user => !user.name || (user.name==='小家主人' && !user.nickname && !user.wxNickname)
function updateProfile(db,user,data) {
  check(data && typeof data==='object' && !Array.isArray(data),'请填写资料')
  const wxNickname=text(data.wxNickname ?? user.wxNickname,15)
  const nickname=text(data.nickname ?? data.name,15)
  const avatar=data[uploaded]?.() ?? data.avatar ?? user.avatar
  const defaults=db.config?.avatars || [0,1,2,3,4,5,6,7,8]
  check(avatar===user.avatar || defaults.includes(avatar) || data[uploaded],'请选择可用头像')
  const fields=profile({name:nickname || wxNickname,avatar,taste:data.taste ?? user.taste,avoid:data.avoid ?? user.avoid})
  if (avatar!==user.avatar && /^avatar-[a-f0-9]{44}$/.test(user.avatar)) {
    db.removed.push('/avatars/'+user.avatar.slice(7)+'.jpg')
  }
  Object.assign(user,fields,{nickname,wxNickname})
  db.save(user)
}
function recipe(r, prev, library=[]) {
  check(r && typeof r==='object','请填写菜谱')
  const custom = typeof r.image==='string' && /^cover-[0-9a-f]{44}$/.test(r.image)
  if (custom) check(r[uploaded] || r.image===prev?.image || library.some(item=>item.image===r.image),'无效封面，请重新上传')
  const minutes = Number(r.minutes || 0)
  check(Number.isInteger(minutes) && minutes >= 0 && minutes <= 999, '烹饪时间应在 0 到 999 分钟之间')
  return {
    name: text(r.name, 32, '菜名'), image: photos.has(r.image) || custom ? r.image : '', minutes,
    category: text(r.category ?? prev?.category,12),
    ingredients: text(r.ingredients, 1800), steps: text(r.steps, 4000), note: text(r.note, 500),
    source: prev ? prev.source : r.source === 'HowToCook' ? 'HowToCook' : '',
    sourceUrl: prev ? prev.sourceUrl : typeof r.sourceUrl === 'string' && r.sourceUrl.startsWith('https://github.com/Anduin2017/HowToCook/blob/master/dishes/') ? r.sourceUrl.slice(0,600) : '',
    rev: (prev?.rev || 0) + 1
  }
}
function kitchen(user, name, withRecipes = false) {
  const k = { id: id('k'), name: text(name,16,'厨房名称'), owner: user.id, invite: token(), inviteIssuer:user.id,
    members: {}, recipes: withRecipes ? starter() : [], events: [], wishes: [] }
  addMember(k, user, 'owner')
  return k
}
function addMember(k, user, role = 'friend') {
  k.members[user.id] = { ...profile(user), id: user.id, role }
  if (!user.rooms.includes(k.id)) user.rooms.push(k.id)
}
function isFamily(k, uid) {
  return ['owner','family'].includes(k.members[uid]?.role)
}
function visible(k, e, uid) {
  if (!e) return false
  // 已入厨的账号只看成员邀请，旧数据中的来宾记录不能绕过撤邀。
  if (!has(k.members,uid)) return has(e.guests || {},uid)
  return e.host === uid || e.scope === 'friends' || (e.scope === 'family' && isFamily(k,uid))
    || (['private','family'].includes(e.scope) && e.invited.includes(uid))
}
function going(k,e) {
  return Object.keys(e.answers).filter(u => e.answers[u] === 'yes' && visible(k,e,u))
}
// 历史同桌人只用于展示和还原采购单。访问和写入始终按当前邀请判断。
function attendance(k,e) {
  if (e.stage!=='done') return going(k,e)
  if (e.attendees) return Object.keys(e.attendees)
  // 旧数据在小聚索引里已经保存了散席时的人数。
  const index=e.people ? e : k.events.find(m=>m.id===e.id && m.stage==='done')
  return index?.people || going(k,e)
}
function canReadMemories(k,e,uid) {
  return visible(k,e,uid) && (e.published || e.answers[uid]==='yes')
}
function details(k, e, input) {
  const { date, time, scope, theme, invited } = input
  check(/^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date, '请选有效日期')
  check(/^([01]\d|2[0-3]):[0-5]\d$/.test(time), '请选有效时间')
  check(['private','family','friends'].includes(scope), '请选择邀请范围')
  const recipients = Array.isArray(invited) ? [...new Set(invited.filter(u => has(k.members, u) && u !== e.host))] : []
  // 只邀家人时，仅保留此前由发起人单独确认、后来入厨的朋友，不能从表单新增。
  const approved = scope === 'family' && e.scope === 'family' ? e.invited : []
  return Object.assign(e, {
    title: text(input.title,30,'请柬标题'), place: text(input.place,50,'地点'), message: text(input.message,160),
    date, time, scope, theme: ['home','hotpot','birthday','moon','garden'].includes(theme) ? theme : 'garden',
    invited: scope === 'private' ? recipients : approved
  })
}
function newMeal(k, uid, data) {
  return details(k, {
    id: id('e'), kitchen: k.id, host: uid, guestPass:token(), stage: 'open', answers: { [uid]: 'yes' },
    dishes: [], shopping: {}, extra: [], memories: [], published: false, rating: {}, rev: 0, inviteRev:1
  },data)
}
function newDish(r, uid, extras = {}) {
  return { ...recipe(r, r), id: id('d'), author: uid, fans: [uid], cook: '', bring: false, selected: true,
    from: '', origin: '', shareable: true, preference: '', ...extras }
}
function indexMeal(k, e) {
  e.rev++
  const { id, title, date, time, scope, theme, host, invited, place, stage, published } = e
  const dishes = e.dishes.filter(d => d.selected)
  const info = {
    id, title, date, time, scope, theme, host, invited, place, stage, published,
    guests:e.guests || {}, rev:e.rev, pendingCount:e.requests?.length || 0,
    people: attendance(k,e), answers: e.answers,
    menu: dishes.map(d => ({ name: d.name, image: d.image, cook: d.cook, author: d.author, fans: d.fans.length })),
    total: dishes.length, claimed: dishes.filter(d => d.cook).length,
    memoryCount: e.memories.length
  }
  k.events = [info,...k.events.filter(s => s.id !== e.id)]
}
function mealView(k,e,uid) {
  const canRemember = going(k,e).includes(uid)
  const {guestPass,requests,declined,...meal}=e
  const invitation=e.host===uid && e.stage!=='done' ? {guestPass,requests:requests || []} : {}
  return { ...meal, ...invitation, inviteRev:e.inviteRev ?? 1, canRemember, memories: canRemember || e.published ? e.memories : [],
    rating: canRemember || e.published ? e.rating : {} }
}
function kitchenView(k,uid) {
  const { invite, inviteIssuer, events, ...rest } = k
  return { ...rest, invite: isFamily(k,uid) ? invite : '',
    events: events.filter(s => visible(k,s,uid)).map(s => {
      const people = attendance(k, s)
      return { ...s, people, pendingCount:s.host===uid ? s.pendingCount : 0,
        memoryCount: canReadMemories(k,s,uid) ? s.memoryCount : 0 }
    }) }
}
function uniqueName(list,name,except) {
  check(!list.some(r => r.id !== except && cleanName(r.name) === cleanName(name)), '已有同名菜，可编辑原菜或换个名字')
}
module.exports = { validId, uploaded, check, id, token, cleanName, has, text, profile, needsProfile, updateProfile, recipe, kitchen, addMember, isFamily,
  visible, going, attendance, canReadMemories, details, newMeal, newDish, indexMeal, mealView, kitchenView, uniqueName }
