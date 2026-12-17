import { coverURL } from '@/api'
export const scopes = { private:'专属邀约', family:'家人小聚', friends:'亲友小聚' }
export const roles = { owner:'创建人', family:'家人', friend:'厨房好友' }
export const themes = {
  home:['等你回家','今天辛苦啦，晚上回来吃饭。'],
  garden:['老友相聚','好久没见，咱们聚聚吧。想吃什么，记得告诉我。'],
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
export const face = i => typeof i==='string' ? coverURL(i) || '/static/art/face0.jpg' : '/static/art/face'+(i || 0)+'.jpg'
export const art = name => '/static/art/'+name+'.jpg'
export const photo = x => coverURL(x) || (x && !x.startsWith('cover-') ? '/static/food/'+x+'.jpg' : '/static/icons/bowl.svg')
export const icon = name => '/static/icons/'+name+'.svg'
export const sorted = list=>[...list].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
export const toast = title => uni.showToast({title:String(title),icon:'none',duration:2300})
export function confirm(title,content = '',confirmText='确定') {
  return new Promise(resolve=>uni.showModal({title,content,confirmText,confirmColor:'#b84932',
    success:r=>resolve(r.confirm),fail:()=>resolve(false)}))
}
