const {test}=require('node:test')
const assert=require('node:assert/strict')
const {agenda,meetingInfo,packMessage,suggestTitle,mealStatus,orderable,memoriesOf,onTable,menuSummary}=require('../utils/meeting')
const {suggestMenu,swapDish}=require('../utils/picks')
const {paths,finishOrdering}=require('../utils/navigation')
const {createPreview}=require('../api/preview-store')
const {starter}=require('../../server/src/domain/starter')

const event=(id,date,time,answer,stage='open')=>({
  id,date,time,stage,host:'b',answers:{a:answer},people:answer==='yes'?['a','b']:['b'],menu:[]
})
const events=[
  event('later','2026-12-22','12:00','yes'),
  event('past','2026-12-12','10:00','yes','done'),
  event('pending','2026-12-15','11:00'),
  event('declined','2026-12-15','18:00','no'),
  event('tonight','2026-12-15','19:00','yes','fixed')
]

test('下次小聚只突出最近确认的约定，按日筛选不会串到回忆',()=>{
  const today='2026-12-15'
  const next=agenda(events,'a',today,false)
  assert.equal(next.featured.id,'tonight')
  assert.deepEqual(next.meals.map(m=>m.id),['pending','declined','later'])
  assert.equal(next.dates.has('2026-12-12'),false)
  assert.equal(agenda(events,'a',today,false,'2026-12-12').meals.length,0)
  assert.equal(agenda(events,'a',today,true,today).meals.length,0)
  assert.equal(agenda(events,'a',today,true).featured,null)
  assert.equal(agenda(events,'a',today,false,today).meals.length,3)
  assert.deepEqual(orderable(events,'a').map(m=>m.id),['later'])
  assert.equal(mealStatus(events[2],'a'),'待回应')
  assert.equal(mealStatus(events[4],'a'),'菜单已定')
})

test('详细地址、碰面说明和选点往返不丢失，旧邀请语原样保留',()=>{
  const info={message:'今晚见\n等你来。',address:'春风路 16 号',arrival:'东门见',point:{latitude:30.123456,longitude:120.123456}}
  assert.deepEqual(meetingInfo(packMessage(info)),info)
  assert.equal(meetingInfo('地址：老地方').message,'地址：老地方')
  assert.equal(packMessage({message:'旧请柬'}),'旧请柬')
  assert.equal(meetingInfo(packMessage({arrival:'北门碰面'})).arrival,'北门碰面')
  assert.equal(meetingInfo('【见面地点】\n地图坐标：96,188').point,null)
  assert.equal(suggestTitle({date:'2026-12-19',time:'19:00',place:'阿屿家 · 云栖花园',theme:'hotpot'}),'周六，在阿屿家涮火锅')
})

test('预览三场小聚可区分，修改地点后重开不会被示例覆盖',async()=>{
  let data
  const device={read:()=>data,write:value=>{data=value}}
  const run=createPreview(device,{demo:true})
  const {kitchen,me}=await run({op:'state'})
  const room=kitchen.id
  const open=kitchen.events.filter(t=>t.stage==='open')
  assert.equal(new Set(open.map(t=>t.place)).size,3)
  assert.deepEqual(new Set(open.map(t=>mealStatus(t,me.id))),new Set(['待回应','我发起','已赴约']))
  const meal=open.find(t=>t.host===me.id).id
  const detail=(await run({op:'state',room,meal})).meal
  assert.ok(meetingInfo(detail.message).address)
  await run({op:'editMeal',room,meal,inviteRev:detail.inviteRev,data:{place:'我家',message:'来吃饭'}})
  const reopened=await createPreview(device)({op:'state',room,meal})
  assert.equal(reopened.meal.place,'我家')
  assert.equal(reopened.meal.message,'来吃饭')
  const match=onTable(detail,' 外婆 红烧肉 ')
  assert.ok(match)
  assert.ok(menuSummary(detail.dishes).includes('荤菜'))
})

test('本地推荐遵守用时，换菜不重复并保留指定菜品',()=>{
  const recipes=starter()
  const recent=new Set(['番茄炒蛋'])
  const random=()=>0.25
  const filter={people:2,balance:'均衡',minutes:30,recent}
  const first=suggestMenu(recipes,filter,random)
  assert.equal(first.length,3)
  assert.equal(new Set(first.map(r=>r.id)).size,3)
  assert.ok(first.every(r=>r.minutes&&r.minutes<=30))
  assert.ok(!first.some(r=>r.name==='番茄炒蛋'))
  const kept=first[1]
  const second=suggestMenu(recipes,{...filter,keep:[kept],previous:first.map(r=>r.id)},random)
  assert.ok(second.includes(kept))
  const swapped=swapDish(recipes,first,1,30,recent,random)
  assert.ok(swapped && !first.includes(swapped))
  assert.equal(swapDish(first,first,0,30,recent,random),undefined)
  assert.equal(suggestMenu([],filter).length,0)
})

test('足迹仅统计本人参加且已经结束的小聚',()=>{
  const dish={name:'蒜蓉小青菜',cook:'a',fans:3}
  const records=[...events.map(m=>({...m,menu:[dish]})),event('other','2026-01-01','09:00','no','done')]
  const result=memoriesOf(records,'a')
  assert.deepEqual(result.counts,[1,1,1])
  assert.equal(result.first,'2026-12-12')
  assert.deepEqual(result.friend,['b',1])
  assert.equal(result.favorite,dish.name)
})

test('从点菜列表打开详情、手写时，保存后回到列表继续点菜',t=>{
  const calls=[]
  global.getCurrentPages=()=>[paths.dinner,paths.search,paths.edit].map(route=>({route}))
  global.uni={navigateBack:({delta})=>calls.push(delta)}
  t.after(()=>{delete global.uni;delete global.getCurrentPages})
  finishOrdering('room','meal')
  assert.deepEqual(calls,[1])
})
