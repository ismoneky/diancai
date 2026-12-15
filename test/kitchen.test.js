const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { createLocal } = require('../server/local')
const { id } = require('../cloudfunctions/sishi/model')
const { search, parseRecipe } = require('../cloudfunctions/sishi/search')
const { parse } = require('../cloudfunctions/sishi/shopping')

const getInvitation = k => k.id+'.'+k.invite
const payload = (scope='friends',invited=[]) => ({
  title:'围炉煮茶', date:'2026-12-20', time:'18:30', place:'小院', theme:'garden', scope, invited
})
async function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'sishi-test-'))
  const local = createLocal(dir,false)
  t.after(()=>{local.close(); fs.rmSync(dir,{recursive:true,force:true})})
  const run = local.run
  const [owner,family,guest,friend] = [id('u'),id('u'),id('u'),id('u')]
  assert.equal((await run(owner,{op:'state'})).kitchen,null)
  for (const [i,uid] of [owner,family,guest,friend].entries()) {
    await run(uid,{op:'profile',data:{name:'家人'+i}})
  }
  const k = (await run(owner,{op:'createKitchen',name:'小院',starter:true})).kitchen
  const invitation = getInvitation(k)
  for (const u of [family,guest,friend]) await run(u,{op:'join',invitation})
  const send = (uid,op,p={}) => run(uid,{room:k.id,op,...p})
  await send(owner,'member',{uid:family,role:'family'})
  const meal = (await send(owner,'createMeal',{data:payload()})).meal.id
  const at=(uid,op,p={})=>send(uid,op,{meal,...p})
  await Promise.all([guest,family].map(u=>at(u,'respond',{answer:'yes'})))
  return {owner,family,guest,friend,k,invitation,send,run,at,meal,dir}
}
test('邀请范围、回收邀请码、移除成员及伪造身份',async t=>{
  const {owner,family,guest,friend,invitation,send,at,run}=await setup(t)
  const priv=(await send(family,'createMeal',{data:payload('private',[guest])})).meal
  const household=(await send(owner,'createMeal',{data:payload('family')})).meal
  assert.equal((await send(guest,'state')).kitchen.invite,'')
  assert.equal((await send(guest,'state')).kitchen.events.length,2)
  assert.equal((await send(friend,'state')).kitchen.events.length,1)
  assert.equal((await send(family,'state')).kitchen.events.length,3)
  await assert.rejects(send(guest,'state',{meal:household.id}),/未受邀/)
  await assert.rejects(send(owner,'state',{meal:priv.id}),/未受邀/)
  await assert.rejects(send(friend,'state',{meal:priv.id,uid:guest}),/未受邀/)
  await assert.rejects(send(guest,'createMeal',{data:payload()}),/权限/)
  await send(family,'editMeal',{meal:priv.id,data:payload('private',[friend])})
  await assert.rejects(send(guest,'state',{meal:priv.id}),/未受邀/)
  await send(owner,'member',{uid:guest,role:'remove'})
  await assert.rejects(run(guest,{op:'join',invitation}),/失效/)
  await assert.rejects(at(guest,'state'),/加入/)
})
test('只有点菜人和创建人能改当次菜谱，冲突时阻止覆盖',async t=>{
  const {owner,family,guest,friend,k,at,send}=await setup(t)
  await assert.rejects(at(friend,'addDish',{data:{name:'蛋羹'}}),/赴约/)
  const r=k.recipes[0]
  const d=(await at(guest,'addDish',{from:k.id,recipeId:r.id})).meal.dishes[0]
  const p={dish:d.id,rev:d.rev,data:{...d,steps:'先焯水'}}
  await at(family,'claim',{dish:d.id})
  await assert.rejects(at(family,'editDish',p),/点菜人/)
  await assert.rejects(at(friend,'editDish',p),/点菜人/)
  const updated=(await at(guest,'editDish',p)).meal.dishes[0]
  assert.equal(updated.steps,p.data.steps)
  await assert.rejects(at(owner,'editDish',p),/已更新/)
  await at(owner,'editDish',{...p,rev:updated.rev,data:{...updated,steps:'用小锅'}})
  assert.equal((await send(owner,'state')).kitchen.recipes[0].steps,r.steps)
  await send(family,'deleteRecipe',{recipeId:r.id})
  assert.equal((await at(guest,'state')).meal.dishes[0].steps,'用小锅')
  await assert.rejects(at(family,'collect',{dish:d.id,name:r.name}),/创建人/)
  const saved=await at(owner,'collect',{dish:d.id,name:r.name})
  assert.equal(saved.kitchen.recipes[0].steps,'用小锅')
  await assert.rejects(at(owner,'collect',{dish:d.id,name:'另存'}),/已经/)
})
test('跨厨房带菜按带菜人的许可收录，普通好友不能从别人的厨房带菜',async t=>{
  const {owner,family,guest,at,run}=await setup(t)
  const other=(await run(guest,{op:'createKitchen',name:'山居',starter:true})).kitchen
  await run(family,{op:'join',invitation:getInvitation(other)})
  const p={recipeId:other.recipes[2].id,from:other.id}
  await assert.rejects(at(family,'addDish',p),/权限/)
  let d=(await at(guest,'addDish',p)).meal.dishes[0]
  await assert.rejects(at(owner,'collect',{dish:d.id,name:'山居煲汤'}),/许可/)
  d=(await at(guest,'addDish',{...p,recipeId:other.recipes[3].id,allowSave:true})).meal.dishes[1]
  const r=await at(owner,'collect',{dish:d.id,name:'山居鱼'})
  assert.equal(r.kitchen.recipes[0].credit,'山居')
  assert.equal(r.rooms.length,1)
})
test('并发点同一道菜合并、采购分工、自带及重新核对用料',async t=>{
  const {guest,family,owner,at}=await setup(t)
  const data={name:'紫菜蛋花汤',ingredients:'鸡蛋 2个\n盐 2克'}
  await Promise.all([guest,owner].map(u=>at(u,'addDish',{data})))
  const m=(await at(owner,'state')).meal
  assert.equal(m.dishes.length,1)
  assert.equal(m.dishes[0].fans.length,2)
  const dish=m.dishes[0].id
  await at(guest,'addDish',{data:{name:'白煮蛋',ingredients:'鸡蛋 3个\n盐 3g'}})
  const together=(await at(owner,'state')).meal.list
  assert.deepEqual(together.map(row=>row.amount),[5,5])
  const line=together[0]
  await at(owner,'purchase',{key:line.key,owner:family})
  const checked=(await at(family,'purchase',{key:line.key,done:true})).meal.list[0]
  assert.equal(checked.done,true)
  assert.equal(checked.owner,family)
  const separate=(await at(guest,'claim',{dish,bring:true})).meal.list
  assert.equal(separate.length,4)
  assert.ok(separate.every(row=>!row.done))
  assert.equal(separate.filter(row=>row.owner===guest).length,2)
  await assert.rejects(at(owner,'claim',{dish}),/认领/)
  const pending=await at(guest,'respond',{answer:'maybe'})
  assert.equal(pending.meal.dishes[0].cook,'')
  await at(owner,'selectDish',{dish,selected:false})
  const fixed=(await at(family,'stage',{stage:'fixed'})).meal
  assert.equal(fixed.list.find(row=>row.name==='鸡蛋').amount,3)
  await assert.rejects(at(family,'addDish',{data}),/定菜单/)
  await at(owner,'stage',{stage:'open'})
  await at(owner,'addItem',{text:'纸巾 2包'})
  assert.equal((await at(family,'state')).meal.list.at(-1).amount,2)
})
test('小聚结束，默认只向参加者返回回忆和照片，公开可撤销',async t=>{
  const {owner,friend,guest,at,dir}=await setup(t)
  await assert.rejects(at(owner,'stage',{stage:'fixed'}),/至少/)
  await at(owner,'addDish',{data:{name:'饺子'}})
  await at(owner,'stage',{stage:'fixed'})
  await at(owner,'stage',{stage:'done'})
  await assert.rejects(at(friend,'respond',{answer:'yes'}))
  await assert.rejects(at(friend,'remember',{text:'我不在场'}))
  await assert.rejects(at(friend,'photos'))
  await assert.rejects(at(guest,'publicMemory',{published:true}))
  const image=fs.readFileSync(path.join(__dirname,'../src/static/art/face1.jpg')).toString('base64')
  await assert.rejects(at(friend,'remember',{image}))
  const posted=await at(guest,'remember',{text:'明年再见',image})
  const {photo,id}=posted.meal.memories[0]
  assert.equal(fs.readdirSync(path.join(dir,'photos')).length,1)
  await assert.rejects(at(owner,'remember',{text:'不是我的照片',photo}))
  await at(guest,'rate',{stars:5})
  const first=await at(friend,'state')
  assert.equal(first.meal.memories.length,0)
  assert.equal(first.kitchen.events[0].memoryCount,0)
  assert.deepEqual(first.meal.rating,{})
  await at(owner,'publicMemory',{published:true})
  assert.equal((await at(friend,'state')).meal.memories[0].text,'明年再见')
  assert.match((await at(friend,'photos')).photos[photo],/^\/photos\//)
  await at(owner,'publicMemory',{published:false})
  await assert.rejects(at(friend,'photos'))
  await at(guest,'forget',{item:id})
  assert.equal(fs.readdirSync(path.join(dir,'photos')).length,0)
  await assert.rejects(at(guest,'remember',{photo}))
})
test('共同许愿与家庭菜谱管理',async t=>{
  const {family,guest,friend,send}=await setup(t)
  await send(guest,'wish',{name:'春饼'})
  const w=(await send(friend,'wish',{name:' 春 饼 '})).kitchen.wishes
  assert.equal(w.length,1)
  assert.equal(w[0].fans.length,2)
  await assert.rejects(send(friend,'deleteWish',{item:w[0].id}))
  await send(family,'deleteWish',{item:w[0].id})
  const data={name:'春饼'}
  await assert.rejects(send(guest,'saveRecipe',{data}))
  const r=await send(family,'saveRecipe',{data})
  assert.equal(r.kitchen.recipes[0].name,'春饼')
})
test('食材范围保留原文，菜名同义词及远程 Markdown 解析',()=>{
  assert.deepEqual(parse('鸡翅 10 ～ 12 只'),{name:'鸡翅 10 ～ 12 只',unit:'',amount:0})
  assert.ok(search('鸡翅').some(r=>r.name==='可乐鸡翅'))
  assert.deepEqual(search('西红柿'),search('番茄'))
  const recipe=parseRecipe('# 小炒\n## 必备原料和工具\n- 番茄 2个\n## 操作\n1. 切块\n2. 炒熟\n## 附加内容\n- 热食')
  assert.deepEqual(recipe,{ingredients:'番茄 2个',steps:'切块\n炒熟',note:'热食'})
})
