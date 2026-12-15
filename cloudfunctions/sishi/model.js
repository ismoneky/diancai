const { id, token } = require('./identifiers')
const { starter } = require('./starter')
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
  return { name: text(u.name, 15, '昵称'), avatar: Math.min(8, Math.max(0, Number(u.avatar) | 0)),
    taste: text(u.taste, 80), avoid: text(u.avoid, 80) }
}
// 仅服务端处理过的文件、已有封面和公共库图片可以作为自定义封面。
const uploaded = Symbol('uploaded')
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
  const k = { id: id('k'), name: text(name,16,'厨房名称'), owner: user.id, invite: token(),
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
  if (!e || !has(k.members,uid)) return false
  return e.host === uid || e.scope === 'friends' || (e.scope === 'family' && isFamily(k,uid))
    || (e.scope === 'private' && e.invited.includes(uid))
}
function going(k,e) {
  return Object.keys(e.answers).filter(u => e.answers[u] === 'yes' && visible(k,e,u))
}
function details(k, e, input) {
  const { date, time, scope, theme, invited } = input
  check(/^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date, '请选有效日期')
  check(/^([01]\d|2[0-3]):[0-5]\d$/.test(time), '请选有效时间')
  check(['private','family','friends'].includes(scope), '请选择邀请范围')
  const recipients = Array.isArray(invited) ? [...new Set(invited.filter(u => has(k.members, u) && u !== e.host))] : []
  return Object.assign(e, {
    title: text(input.title,30,'请柬标题'), place: text(input.place,50,'地点'), message: text(input.message,160),
    date, time, scope, theme: ['home','hotpot','birthday','moon','garden'].includes(theme) ? theme : 'garden',
    invited: scope === 'private' ? recipients : []
  })
}
function newMeal(k, uid, data) {
  return details(k, {
    id: id('e'), kitchen: k.id, host: uid, stage: 'open', answers: { [uid]: 'yes' },
    dishes: [], shopping: {}, extra: [], memories: [], published: false, rating: {}, rev: 0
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
    people: going(k,e), answers: e.answers,
    menu: dishes.map(d => ({ name: d.name, image: d.image, cook: d.cook, author: d.author, fans: d.fans.length })),
    total: dishes.length, claimed: dishes.filter(d => d.cook).length,
    memoryCount: e.memories.length
  }
  k.events = [info,...k.events.filter(s => s.id !== e.id)]
}
function mealView(k,e,uid) {
  const canRemember = going(k,e).includes(uid)
  return { ...e, canRemember, memories: canRemember || e.published ? e.memories : [],
    rating: canRemember || e.published ? e.rating : {} }
}
function kitchenView(k,uid) {
  const { invite, events, ...rest } = k
  return { ...rest, invite: isFamily(k,uid) ? invite : '',
    events: events.filter(s => visible(k,s,uid)).map(s => {
      const people = going(k, s)
      return { ...s, people, memoryCount: s.published || people.includes(uid) ? s.memoryCount : 0 }
    }) }
}
function uniqueName(list,name,except) {
  check(!list.some(r => r.id !== except && cleanName(r.name) === cleanName(name)), '已有同名菜，可编辑原菜或换个名字')
}
module.exports = { uploaded, check, id, token, cleanName, has, text, profile, recipe, kitchen, addMember, isFamily,
  visible, going, details, newMeal, newDish, indexMeal, mealView, kitchenView, uniqueName }
