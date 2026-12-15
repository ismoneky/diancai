import { computed, reactive } from 'vue'
import { api } from './api'

export const s = reactive({
  me:null, kitchen:null, rooms:[], meal:null, tab:'home', panel:'menu', dialogs:[],
  loading:true, busy:false, offline:false, error:'', invitation:'', target:null, filter:''
})
export const me = computed(()=> s.me || {})
export const k = computed(()=> s.kitchen || { recipes:[], events:[], members:{}, wishes:[] })
export const e = computed(()=> s.meal)
export const owner = computed(()=>!!s.kitchen && k.value.owner === me.value.id)
export const family = computed(()=> owner.value || member(me.value.id).role === 'family')
export const manages = computed(()=> family.value || (s.meal && s.meal.host === me.value.id))
export const joining = computed(()=>s.meal?.answers[me.value.id] === 'yes')
export const top = computed(()=>s.dialogs[s.dialogs.length-1])
export const scopes = { private:'专属邀约', family:'家人小聚', friends:'亲友小聚' }
export const roles = { owner:'创建人', family:'家人', friend:'厨房好友' }
export const themes = {
  home:['等你回家','今天辛苦啦，晚上回来吃饭。'],
  garden:['老友相聚','好久没见，一起吃顿饭吧。想吃什么，记得告诉我。'],
  hotpot:['围炉小聚','锅底已经选好了，带上你爱吃的菜来吧！'],
  birthday:['生日快乐','今天的主角是你，我们一起吹蜡烛。'],
  moon:['月下团圆','人齐了，才算团圆。留了你最喜欢的位子。']
}
export const answers = { yes:'已赴约', maybe:'晚点确定', no:'这次不来' }
export const nowDate = () => new Date(Date.now()+28800000).toISOString().slice(0,10)
export const pad = n=>String(n).padStart(2,'0')
export function fullDate(date) {
  const t = new Date(date+'T12:00:00')
  return (t.getMonth()+1)+'月'+t.getDate()+'日 周'+'日一二三四五六'[t.getDay()]
}
export function when(date) {
  const offset = (Date.parse(date)-Date.parse(nowDate()))/86400000
  return offset === 0 ? '今天' : offset === 1 ? '明天' : fullDate(date)
}
export const face = i => '/static/art/face'+(i || 0)+'.jpg'
export const art = name => '/static/art/'+name+'.jpg'
export const photo = x => x ? '/static/food/'+x+'.jpg' : '/static/icons/bowl.svg'
export const icon = name => '/static/icons/'+name+'.svg'
export const member = uid => k.value.members[uid] || { name:'昔日好友', avatar:8 }
export const sorted = list=>[...list].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
export const toast = title => uni.showToast({title:String(title),icon:'none',duration:2300})
export function confirm(title,content = '',confirmText='确定') {
  return new Promise(resolve=>uni.showModal({title,content,confirmText,confirmColor:'#b84932',
    success:r=>resolve(r.confirm),fail:()=>resolve(false)}))
}
let counter = 0
export function open(type,data={}) { s.dialogs.push({ type, data, key: ++counter }) }
export function openWish(w) {
  const match=k.value.recipes.find(r=>r.name===w.name)
  if (match) open('recipe',{r:match,from:k.value.id,add:true,preference:w.note})
  else open('editRecipe',{r:{name:w.name},add:true,preference:w.note})
}
export function close(all=false) { if (all===true) s.dialogs=[]; else s.dialogs.pop() }
export function nav(tab) {
  if (!s.busy) requestNumber++
  close(true)
  s.meal=null
  s.tab=tab
  s.filter=''
  uni.pageScrollTo({scrollTop:0,duration:0})
}
let requestNumber = 0
const roomKey='ss-active'
const cacheKey='ss-recent-'+(import.meta.env.VITE_CLOUD_ENV || 'local')
function apply(result) {
  const { me,rooms,kitchen,meal } = result
  Object.assign(s,{me,rooms,kitchen,meal,offline:false,error:''})
  if (!kitchen) {
    uni.removeStorageSync(cacheKey)
    uni.removeStorageSync(roomKey)
  } else {
    try {
      uni.setStorageSync(roomKey,kitchen.id)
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
export async function doIt(op,payload={},success='',quiet=false) {
  if (s.offline && op!=='state') { toast('当前离线，请重新连接后再操作');return false }
  if (s.busy) return false
  const seq = ++requestNumber
  if (op !== 'state') s.busy=true
  try {
    const room=s.kitchen?.id
    const meal=s.meal?.id
    let result = await api({ room, meal, op, ...payload })
    if (op==='profile' && meal) result=await api({op:'state',room,meal})
    if (seq !== requestNumber) return false
    apply(result)
    if (result.message || success) toast(result.message || success)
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
    if (!s.me) s.error=msg
    return false
  } finally {
    if (op !== 'state') s.busy=false
  }
}
export async function refresh() {
  if (!s.busy && !top.value) await doIt('state',{},'',true)
}
export async function showMeal(id,panel='menu') {
  if (!await doIt('state',{meal:id})) return
  close(true)
  s.panel = panel
  uni.pageScrollTo({scrollTop:0,duration:0})
}
export async function switchKitchen(room) {
  if (await doIt('state',{room,meal:''})) nav('home')
}
export async function bootstrap(options={}) {
  s.loading=true
  s.error=''
  s.invitation=options.join || ''
  try {
    const data=await api({op:'state',room:options.room || uni.getStorageSync(roomKey) || '',invitation:s.invitation || options.meal})
    apply(data)
    if (s.invitation) {
      const target=await api({op:'previewJoin',invitation:s.invitation})
      if (target.joined) await switchKitchen(target.room)
      else open('join',{code:s.invitation,name:target.name})
    } else if (options.meal) {
      const ok=await doIt('state',{room:options.room,meal:options.meal})
      if (ok) open('invitation')
    }
  } catch (err) {
    const cache=uni.getStorageSync(cacheKey)
    if (!s.me && cache && !options.join && !options.meal) { apply(cache); s.offline=true }
    else if (s.me) toast(err.message || '请检查邀请链接')
    else s.error=err.message || '连接失败，请检查云开发环境'
  } finally { s.loading=false }
}

export function shareParams() {
  const join = top.value?.type==='members' || top.value?.type==='shareKitchen'
  let query='',title='四时三餐 · 四时有味，三餐有约'
  if (join && family.value && k.value.invite) {
    query='?join='+k.value.id+'.'+k.value.invite
    title='邀请你加入「'+k.value.name+'」'
  } else if (s.meal) {
    query='?room='+k.value.id+'&meal='+s.meal.id
    title=s.meal.scope==='private' ? '有一封请柬，邀你一起吃顿饭' : s.meal.title+' · '+fullDate(s.meal.date)
  }
  return { query,title }
}
export function copyInvite() {
  if (s.offline) return toast("请先重新连接")
  let data=shareParams().query
  // #ifdef H5
  data=window.location.origin+window.location.pathname+'#/pages/home/index'+data
  // #endif
  // #ifdef MP-WEIXIN
  data=data.replace('?join=','')
  // #endif
  uni.setClipboardData({ data })
}
