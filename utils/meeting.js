// 地点简称用现有 place 字段。详细信息放在仅打开请柬时读取的邀请语末尾，旧客户端也能直接阅读。
export function packMessage({message='',address='',arrival='',point=null}) {
  const lines=[]
  if (address.trim()) lines.push('地址：'+address.trim())
  if (arrival.trim()) lines.push('碰面：'+arrival.trim())
  if (point) lines.push('地图坐标：'+point.latitude.toFixed(6)+','+point.longitude.toFixed(6))
  return [message.trim(),lines.length?'【见面地点】\n'+lines.join('\n'):''].filter(Boolean).join('\n\n')
}

export function meetingInfo(text='') {
  const info={message:text,address:'',arrival:'',point:null}
  const match=text.match(/(?:^|\n\n)【见面地点】\n(?:地址：([^\n]+)\n?)?(?:碰面：([^\n]+)\n?)?(?:地图坐标：(-?[\d.]+),(-?[\d.]+))?$/)
  if (!match) return info
  info.message=text.slice(0,match.index)
  info.address=match[1] || ''
  info.arrival=match[2] || ''
  if (Math.abs(+match[3])<=90 && Math.abs(+match[4])<=180) info.point={latitude:+match[3],longitude:+match[4]}
  return info
}

export function suggestTitle({date,time,place,theme}) {
  if(!date) return ''
  const day='周'+'日一二三四五六'[new Date(date+'T12:00:00').getDay()]
  const who=place.split(/[·（(，,]/)[0].trim()
  const where=who && who.length<=9 && who!=='地点待定' ? '在'+who : ''
  const topic={hotpot:'涮火锅',birthday:'过生日',moon:'吃团圆饭',home:'吃家常菜'}
  const action=topic[theme] || (time<'11:00'?'吃早餐':time<'15:00'?'吃午饭':'吃晚饭')
  return day+'，'+(where||'一起')+action
}

export function agenda(events,uid,today,past,selected=''){
  const visible=events.filter(m=>(m.stage==='done')===past)
  const list=visible.filter(m=>!selected||m.date===selected)
    .sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
  const featured=!past&&!selected && list.find(m=>m.date>=today && m.answers[uid]==='yes')
  return {
    dates:new Set(visible.map(m=>m.date)),
    featured:featured || null,
    meals:past?list.reverse():[...list.filter(m=>m.date>=today&&m!==featured),...list.filter(m=>m.date<today)]
  }
}

export function mealStatus(meal,uid){
  const reply=meal.answers[uid]
  if (!reply) return '待回应'
  if (reply!=='yes') return reply==='no'?'已婉拒':'待定'
  if (meal.stage==='fixed') return '菜单已定'
  return meal.host===uid?'我发起':'已赴约'
}

export function orderable(events,uid) {
  return events.filter(m=>m.stage==='open'&&m.people.includes(uid))
    .sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
}

export const dishKey = name => (name||'').replace(/\s/g,'').toLowerCase()
export const onTable = (meal,name) => meal?.dishes.find(d=>dishKey(d.name)===dishKey(name))
export function menuSummary(dishes){
  const counts=new Map()
  for (const dish of dishes) {
    const key=dish.category || '其他'
    counts.set(key,(counts.get(key)||0)+1)
  }
  return Array.from(counts,([key,count])=>key+' '+count).join(' · ')
}

export function memoriesOf(events,uid){
  const records=events.filter(m=>m.stage==='done' && m.people.includes(uid)).sort((a,b)=>a.date.localeCompare(b.date))
  const food=new Map(), friends=new Map()
  let made=0,favorite='',votes=0
  const inc=(map,key)=>map.set(key,(map.get(key)||0)+1)
  for(const m of records){
    for (const person of m.people) if(person!==uid) inc(friends,person)
    for (const dish of m.menu){
      inc(food,dish.name)
      if (dish.cook===uid) {
        made++
        if(dish.fans>votes){votes=dish.fans;favorite=dish.name}
      }
    }
  }
  const most=map=>[...map].sort((a,b)=>b[1]-a[1])[0]
  return {counts:[records.length,food.size,made],first:records[0]?.date,friend:most(friends),usual:most(food),favorite,votes}
}
