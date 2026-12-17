const { check, text, visible, attendance, has, indexMeal, isFamily, needsProfile, updateProfile } = require('./model')

// 来宾始终需要指定小聚。即使传入有效的小聚编号，也不能调用厨房命令。
const guestOps=new Set(['state','respond','addDish','editDish','removeDish','fan','claim',
  'authorizePhoto','photos','remember','forget','rate'])
function checkGuest(k,meal,uid,p) {
  check(k && !k.disabled && meal?.kitchen===k.id && has(meal.guests || {},uid),'请先加入这个厨房或通过请柬赴约')
  check(guestOps.has(p.op) || (p.op==='access' && p.online===true),'来宾只能参与这次小聚')
}

function releaseAssignments(meal,uid) {
  for (const dish of meal.dishes) {
    if (dish.cook===uid) { dish.cook=''; dish.bring=false }
    dish.fans=dish.fans.filter(id=>id!==uid)
  }
  for (const item of Object.values(meal.shopping)) {
    if (item.owner===uid) delete item.owner
  }
}

function removeSeat(meal,uid) {
  if (meal.invited.includes(uid)) {
    meal.invited=meal.invited.filter(id=>id!==uid)
    meal.inviteRev=(meal.inviteRev ?? 1)+1
  }
  if (meal.guests) delete meal.guests[uid]
  if (meal.stage==='done') return
  delete meal.answers[uid]
  releaseAssignments(meal,uid)
}

async function removeMemberSeats(db,k,user) {
  const uid=user.id
  user.visits=(user.visits || []).filter(v=>v.room!==k.id)
  // 普通厨房成员没有来宾入口。用小聚索引定位受影响的场次，和移出厨房一起提交。
  for (const row of k.events) {
    if (!row.invited.includes(uid) && !row.guests?.[uid] &&
        (row.stage==='done' || !has(row.answers,uid))) continue
    const meal=await db.get(row.id)
    check(meal?.kitchen===k.id,'小聚已变化，请刷新')
    removeSeat(meal,uid)
    indexMeal(k,meal)
    db.save(meal)
  }
}

function reviewSeat(k,meal,uid,p) {
  check(meal.host===uid && meal.stage!=='done')
  if (p.op==='removeGuest') {
    const approvedFriend=meal.scope==='family' && meal.invited.includes(p.uid) && !isFamily(k,p.uid)
    check(approvedFriend || (has(meal.guests || {},p.uid) && !k.members[p.uid]),'对方已不是来宾')
    removeSeat(meal,p.uid)
    meal.declined=[...(meal.declined || []),p.uid]
    return
  }
  check(typeof p.accept==='boolean')
  const request=meal.requests?.find(row=>row.id===p.uid)
  check(request,'对方已取消或你已处理过')
  meal.requests=meal.requests.filter(row=>row.id!==p.uid)
  if (p.accept) {
    check(!k.members[request.id],'对方已加入厨房，请在厨房成员里邀请')
    meal.guests={...meal.guests,[request.id]:request}
    meal.answers[request.id]='yes'
  } else meal.declined=[...(meal.declined || []),request.id]
}

// 入厨时将已批准的席位转为本场成员邀请。visits 只记录入口，不授予权限。
async function updateVisits(db,k,user) {
  if (!user.visits?.length) return
  const retained=[]
  for (const visit of user.visits) {
    if (visit.room!==k.id) { retained.push(visit);continue }
    const meal=await db.get(visit.meal)
    if (meal?.kitchen!==k.id) continue
    if (meal.guests?.[user.id]) {
      delete meal.guests[user.id]
      if (!visible(k,meal,user.id)) {
        meal.invited.push(user.id)
        meal.inviteRev=(meal.inviteRev ?? 1)+1
      }
      retained.push(visit)
    } else if (meal.requests?.some(row=>row.id===user.id)) {
      meal.requests=meal.requests.filter(row=>row.id!==user.id)
    } else continue
    indexMeal(k,meal)
    db.save(meal)
  }
  user.visits=retained
}

// 不把厨房文档、完整成员资料或其余请柬交给来宾。
function guestKitchen(k,meal,uid) {
  const people=attendance(k,meal)
  const members={}
  for (const id of new Set([...people,meal.host,uid])) {
    const person=meal.attendees?.[id] || meal.guests?.[id] || k.members[id]
    if (person) members[id]={id,name:person.name,avatar:person.avatar}
  }
  const {id,claimed,memoryCount,stage,date,time,title,theme,host,place,menu,total,rev}=k.events.find(item=>item.id===meal.id)
  const answers=Object.fromEntries(Object.entries(meal.answers).filter(([person])=>has(members,person)))
  const recipes=meal.stage==='open' && people.includes(uid)
    ? k.recipes.map(({id,name,image,minutes,category})=>({id,name,image,minutes,category,ingredients:''})) : []
  return {id:k.id,name:'这次小聚',guest:true,members,recipes,wishes:[],
    events:[{id,people,claimed,stage,date,time,title,theme,host,place,menu,total,rev,answers,
      memoryCount:meal.published || people.includes(uid)?memoryCount:0}]}
}

function guestMeal(meal,summary) {
  const {id,kitchen,host,title,place,message,date,time,theme,scope,stage,dishes,
    canRemember,published,memories,rating,rev}=meal
  const {answers}=summary
  const guests=Object.fromEntries(Object.entries(meal.guests).filter(([person])=>has(answers,person)))
  return {id,kitchen,host,title,place,message,date,time,theme,scope,stage,rev,invited:[],guests,
    answers,canRemember,published,memories,rating,list:[],
    dishes:dishes.map(({origin,from,collected,...dish})=>dish)}
}

// 自动标题可能拼入地点简称，未确认时用通用标题代替。
function previewTitle({title,place}) {
  const location=place.split(/[·（(，,]/)[0].trim()
  return location && title.includes(location) ? '一起小聚' : title
}

// 申请和赴约都只关联本场小聚，绝不修改 user.rooms 或 k.members。
async function guestCard(db,user,p) {
  const meal=await db.get(p.meal)
  const k=await db.get(p.room)
  check(k && !k.disabled && meal?.kitchen===k.id && k.events.some(m=>m.id===meal.id),'请柬已失效')
  const uid=user.id
  if (visible(k,meal,uid)) return {status:'admitted',member:has(k.members,uid)}
  const requests=meal.requests || []
  let pending=requests.find(m=>m.id===uid)
  check(meal.stage!=='done' && meal.guestPass && (pending || meal.guestPass===p.pass || meal.declined?.includes(uid)),'请柬已失效')
  if (meal.declined?.includes(uid)) return {status:'declined'}
  check(!k.members[uid],'请联系发起人把你加入这次的受邀名单')
  if (p.op==='requestSeat' && !pending) {
    if (needsProfile(user)) updateProfile(db,user,p.profile || {name:p.name})
    const name=text(p.name || user.name,15,'称呼')
    pending={id:uid,name,avatar:user.avatar}
    meal.requests=[...requests,pending]
    indexMeal(k,meal)
    db.save(k)
    db.save(meal)
    user.visits=[{room:k.id,meal:meal.id},...(user.visits || []).filter(v=>v.meal!==meal.id)]
    db.save(user)
  }
  const {theme,date,time}=meal
  return {status:pending?'pending':'new', name:pending?.name || user.name,
    ...(!pending && {profile:{avatar:user.avatar,needsProfile:needsProfile(user)},avatars:db.config?.avatars}),
    card:{title:previewTitle(meal),theme,date,time,host:k.members[meal.host]?.name || '朋友'}}
}

// 只保存引用，列出时重新检查权限、取消状态和厨房是否停用。
async function myVisits(db,user) {
  const visits=[]
  for (const {room,meal} of user.visits || []) {
    const k=await db.get(room)
    if (!k || k.disabled) continue
    const row=k.events.find(m=>m.id===meal)
    if (!row) continue
    const admitted=visible(k,row,user.id)
    if (!admitted && (row.stage==='done' || !(await db.get(meal))?.requests?.some(m=>m.id===user.id))) continue
    const {theme,date,time,stage,host}=row
    visits.push({room,meal,title:admitted?row.title:previewTitle(row),theme,date,time,stage,host:k.members[host]?.name || '朋友',
      status:admitted?'admitted':'pending'})
  }
  return {visits}
}

function guestView(k,meal,uid) {
  const kitchen=guestKitchen(k,meal,uid)
  return {kitchen,meal:guestMeal(meal,kitchen.events[0])}
}

module.exports={guestCard,checkGuest,reviewSeat,guestView,myVisits,updateVisits,removeMemberSeats,releaseAssignments}
