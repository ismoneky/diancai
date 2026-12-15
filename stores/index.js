import { computed, reactive } from 'vue'
import { api, previewMode } from '@/api'
export { previewMode }
import { pageURL, go, switchTab } from '@/utils/navigation'
import { art, fullDate, toast } from '@/utils/display'
import { dishKey, orderable, onTable } from '@/utils/meeting'
import { createReminder } from '@/utils/reminder'
export * from '@/utils/display'

export const reminder = reactive(createReminder({
  read: key => uni.getStorageSync(key),
  write: (key, value) => uni.setStorageSync(key, value)
}))
export const s = reactive({
  settings:{}, me:null, kitchen:null, rooms:[], meal:null, dialog:null, busy:false, offline:false
})
export const me = computed(()=> s.me || {})
export const k = computed(()=> s.kitchen || { recipes:[], events:[], members:{}, wishes:[] })
export const e = computed(()=> s.meal)
export const owner = computed(()=>!!s.kitchen && k.value.owner === me.value.id)
export const family = computed(()=> owner.value || member(me.value.id).role === 'family')
export const manages = computed(()=> family.value || (s.meal && s.meal.host === me.value.id))
export const joining = computed(()=>s.meal?.answers[me.value.id] === 'yes')
export const openMeals = computed(()=>orderable(k.value.events,me.value.id))
export const member = uid => k.value.members[uid] || { name:'昔日好友', avatar:8 }
export const dishByline = dish => member(dish.author).name+'点的 · '+dish.fans.length+' 人想吃'
export const top = computed(() => s.dialog)
let counter = 0
export function open(type, data = {}) {
  s.dialog = { type, data, key:++counter }
}
export function close() { s.dialog = null }
export function nav(tab) {
  close()
  switchTab(tab)
}
export function visit(name, params = {}, replace = false) {
  close()
  go(name, { room:s.kitchen?.id, meal:s.meal?.id, ...params }, replace)
}
export function showMeal(id, panel = 'menu', wish) {
  visit('dinner', { meal:id, panel:panel==='memory' ? 'memory' : '', wish })
}
export function wantRecipe(recipe) {
  const meals=openMeals.value
  if (!meals.length) return open('wish',{name:recipe.name})
  if (meals.length>1) return open('pickMeal',{recipe,meals})
  open('quickOrder',{recipe,meal:meals[0]})
}
export function openWish(wish) {
  const recipe = k.value.recipes.find(r => dishKey(r.name) === dishKey(wish.name))
  if (recipe || onTable(e.value,wish.name)) open('quickOrder',{recipe:recipe||wish,preference:wish.note})
  else visit('edit', { wish:wish.id, add:1 })
}

let requestNumber = 0
const roomKey=previewMode?'ss-preview-active':'ss-active'
const cacheKey='ss-recent-'+(import.meta.env.VITE_CLOUD_ENV || import.meta.env.VITE_API_ORIGIN || 'local')
function apply(result) {
  const { me,rooms,kitchen,meal } = result
  s.settings=result.settings || {}
  reminder.selectKitchen(me.id,kitchen?.id)
  Object.assign(s,{me,rooms,kitchen,meal,offline:false})
  if (!kitchen) {
    uni.removeStorageSync(cacheKey)
    uni.removeStorageSync(roomKey)
  } else {
    try {
      uni.setStorageSync(roomKey,kitchen.id)
      if (previewMode) return
      // A read-only copy of the last opened dinner, scoped to this device.
      const cached=uni.getStorageSync(cacheKey)
      const previous=cached?.meal
      const allowed=previous && cached.me?.id===me.id && kitchen.events.some(ev=>ev.id===previous.id && ev.stage!=='done')
      if (meal || !allowed) {
        const last=meal && meal.stage!=='done' ? meal : null
        // Do not cache invitation tokens or the private photo album.
        uni.setStorageSync(cacheKey,{me,rooms,kitchen:{...kitchen,invite:''},meal:last})
      }
    } catch { /* A full device cache must not invalidate a confirmed action. */ }
  }
}
// 冷启动、分享直达和切换小聚共用同一个入口。失效的邀请不能回退到其他厨房的缓存。
export async function loadState({room, meal, join} = {}, force = false) {
  if (!force && s.offline && meal && !join) {
    const cache = uni.getStorageSync(cacheKey)
    if (cache?.me?.id === s.me?.id && cache?.kitchen?.id === room && cache?.meal?.id === meal) {
      s.meal = cache.meal
      return true
    }
  }
  const seq = ++requestNumber
  const id = room || s.kitchen?.id || uni.getStorageSync(roomKey) || ''
  try {
    const result = await api({ op:'state', room:id, meal, invitation:join || meal })
    if (seq !== requestNumber) return false
    if (room && result.kitchen?.id !== room) throw new Error('请先加入这个厨房')
    apply(result)
    return true
  } catch (err) {
    if (seq !== requestNumber) return false
    const cache = uni.getStorageSync(cacheKey)
    if (err.offline && !s.me && !room && !join && !meal && cache) {
      Object.assign(s, cache, { meal:null, offline:true })
      return true
    }
    throw err
  }
}
export async function joinFromLink(code) {
  const target = await api({ op:'previewJoin', invitation:code })
  if (target.joined) await switchKitchen(target.room)
  else open('join', { code, name:target.name })
}
export function leaveDinner() {
  requestNumber++
  s.meal = null
}
export async function doIt(op,payload={},success='',quiet=false) {
  if (s.offline && op!=='state') { toast('当前离线，请重新连接后再操作');return false }
  if (s.busy) return false
  const seq = ++requestNumber
  if (op !== 'state') s.busy=true
  try {
    const room=s.kitchen?.id
    const meal=s.meal?.id
    const answered=op==='respond' && s.meal?.answers[me.value.id]
    let result = await api({ room, meal, op, ...payload })
    if (op==='profile' && meal) result=await api({op:'state',room,meal})
    if (seq !== requestNumber) return false
    const joined = op === 'join' && !s.rooms.some(r => r.id === result.kitchen?.id)
    apply(result)
    if (joined) reminder.offer('home')
    if (op==='respond' && result.meal && answered!==payload.answer) reminder.offer(result.meal.id)
    if (op==='addDish' && result.message==='已合并到同一道菜') toast('已合并同名菜，口味和掌勺人不变')
    else if (result.message || success) toast(result.message || success)
    return true
  } catch(err) {
    const msg=err.message || err.errMsg || '操作失败，请重试'
    if (seq!==requestNumber) return false
    if (/不存在或你尚未受邀|请先加入这个厨房/.test(msg) && s.meal) {
      uni.removeStorageSync(cacheKey)
      nav('home')
      try { apply(await api({op:'state',room:s.kitchen?.id})) } catch {}
    }
    if (!quiet) toast(msg)
    return false
  } finally {
    if (op !== 'state') s.busy=false
  }
}
export async function refresh() {
  if (!s.busy && !top.value) await doIt('state',{},'',true)
}
export async function switchKitchen(room) {
  if (await doIt('state',{room,meal:''})) nav('home')
}

export function shareParams(page) {
  const imageUrl = '/static/art/garden.jpg'
  if (previewMode) return { imageUrl, title:'四时三餐 · 四时有味，三餐有约', path:pageURL('home') }
  if (page === 'members' && family.value && k.value.invite) {
    return {
      imageUrl, title:'邀请你加入「' + k.value.name + '」',
      path:pageURL('home', { join:k.value.id + '.' + k.value.invite })
    }
  }
  if (s.meal && ['dinner', 'shopping', 'invitation'].includes(page)) {
    const privateInvite = s.meal.scope === 'private'
    return {
      imageUrl:privateInvite ? imageUrl : art(s.meal.theme),
      title:privateInvite ? '有一封请柬，邀你一起吃顿饭' : s.meal.title + ' · ' + fullDate(s.meal.date) + ' ' + s.meal.time,
      path:pageURL('invitation', { room:k.value.id, meal:s.meal.id })
    }
  }
  return { imageUrl, title:'四时三餐 · 四时有味，三餐有约', path:pageURL('home') }
}
export function copyInvite(page) {
  if (previewMode) return toast('单机体验暂不能发送邀请')
  if (s.offline) return toast('请先重新连接')
  const { path } = shareParams(page)
  let data = path
  // #ifdef H5
  data = window.location.origin + window.location.pathname + '#' + path
  // #endif
  // #ifdef MP-WEIXIN
  if (page === 'members') data = k.value.id + '.' + k.value.invite
  // #endif
  uni.setClipboardData({ data })
}
