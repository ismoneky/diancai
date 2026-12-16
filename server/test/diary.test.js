const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createLocal } = require('./local')
const { snapshot, history } = require('../dist/backup')
const { id } = require('../../shared/domain/model')

const day = (offset=0) => new Date(Date.now()+28800000+offset*86400000).toISOString().slice(0,10)
const data = {date:'2024-02-29',time:'18:20',place:'外婆家',companions:'和妈妈、外婆',count:'3',dishes:'小炒肉'}
const image = fs.readFileSync(path.join(__dirname,'../../miniapp/static/food/pork.jpg')).toString('base64')
async function setup(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sishi-diary-test-'))
  const {run,close}=await createLocal(dir)
  t.after(async()=>{await close();fs.rmSync(dir,{recursive:true,force:true})})
  const owner=id('u')
  const {kitchen}=await run(owner,{op:'state',diaryHome:true})
  const room=kitchen.id
  const send=(uid,op,extra={})=>run(uid,{op,room,...extra})
  const join=async uid=>{
    await run(uid,{op:'profile',data:{name:'小梅'}})
    return run(uid,{op:'join',invitation:room+'.'+kitchen.invite})
  }
  const files=()=>fs.readdirSync(path.join(dir,'photos'))
  return {run,kitchen,room,owner,send,join,files,dir}
}

test('直接打开日记只准备一次空白小家，邀请链接和工作台不触发新建',async t=>{
  const {run,owner,kitchen}=await setup(t)
  assert.equal(kitchen.name,'我的小家')
  assert.equal(kitchen.events.length,0)
  assert.equal(kitchen.wishes.length,0)
  assert.equal(Object.keys(kitchen.members).length,1)
  assert.equal((await run(owner,{op:'state',diaryHome:true})).kitchen.id,kitchen.id)
  const visitor=id('u')
  assert.equal((await run(visitor,{op:'state',diaryHome:true,invitation:'join'})).kitchen,null)
  assert.equal((await run(visitor,{op:'state',diaryHome:true},true)).kitchen,null)
})

test('日记正文按需读取，新成员能看历史，作者之外不能改，同账号不同厨房互不串页',async t=>{
  const {owner,send,join,run}=await setup(t)
  const guest=id('u')
  const result=await send(owner,'record',{data,text:' 一起吃了晚饭 ',file:'假照片'})
  const [{id:item,rev}]=result.kitchen.diary
  assert.equal(result.firstRecord,true)
  assert.equal(result.kitchen.diary[0].text,undefined)
  const page={ids:[item]}
  await assert.rejects(send(guest,'diaryPage',page),/加入/)
  await join(guest)
  const {entries,photos}=await send(guest,'diaryPage',page)
  assert.equal(entries[item].companions,data.companions)
  assert.equal(entries[item].count,3)
  assert.equal(entries[item].text,'一起吃了晚饭')
  assert.equal(entries[item].file,undefined)
  assert.deepEqual(photos,{})
  await assert.rejects(send(guest,'record',{item,rev,data,text:'替别人写'}),/自己的/)
  await assert.rejects(send(guest,'deleteRecord',{item,rev}),/自己的/)
  const other=await run(owner,{op:'createKitchen',name:'另一间厨房'})
  assert.deepEqual((await send(owner,'diaryPage',{...page,room:other.kitchen.id})).entries,{})
  await send(owner,'member',{uid:guest,role:'remove'})
  await assert.rejects(send(guest,'diaryPage',page),/加入/)
  await assert.rejects(send(owner,'diaryPage',{ids:Array(13).fill(item)}),/分页/)
  await assert.rejects(send(owner,'record',{text:'只有文字',data:{...data,date:day(1)}}),/日期/)
  await assert.rejects(send(owner,'record',{text:'只有文字',data:{...data,time:'24:60'}}),/时间/)
  await assert.rejects(send(owner,'record',{text:'人数无效',data:{...data,count:0}}),/人数/)
  await assert.rejects(send(owner,'record',{data,file:'fake',text:'   '}),/写句话/)
})

test('仅照片可保存，编辑检查版本并保留原图，替换、失败与删除正确清理照片',async t=>{
  const {owner,send,files}=await setup(t)
  const write=extra=>send(owner,'record',{data,...extra})
  const result=await write({image})
  const [{id:item,rev}]=result.kitchen.diary
  const first=files()
  assert.equal(first.length,1)
  const read=()=>send(owner,'diaryPage',{ids:[item]})
  assert.match((await read()).photos[item],/^\/photos\/.+\?until=.+&sig=/)
  const edited=await write({item,rev,text:'加一点文字'})
  assert.equal(edited.firstRecord,false)
  assert.deepEqual(files(),first)
  await assert.rejects(write({item,rev,image}),/已更新/)
  assert.deepEqual(files(),first)
  await write({item,rev:2,image})
  assert.equal(files().length,1)
  assert.notDeepEqual(files(),first)
  await assert.rejects(write({item,rev:3,removePhoto:true}),/写句话/)
  assert.equal(files().length,1)
  await write({item,rev:3,removePhoto:true,text:'只留下文字'})
  assert.deepEqual(files(),[])
  await write({item,rev:4,image})
  const removed=await send(owner,'deleteRecord',{item,rev:5})
  assert.equal(removed.kitchen.diary.length,0)
  assert.deepEqual(files(),[])
  assert.deepEqual((await read()).entries,{})
  assert.equal((await write({text:'再次记下'})).firstRecord,false)
})

test('备份复制照片时换图，恢复后正文与图片属于同一个版本，不遗留半份备份',async t=>{
  const {dir,owner,room,send,files}=await setup(t)
  const saved=await send(owner,'record',{data,text:'旧照片',image})
  const [{id:item,rev}]=saved.kitchen.diary
  const before=await snapshot(dir)
  const original=path.join(dir,'photos',files()[0])
  const next=fs.readFileSync(path.join(__dirname,'../../miniapp/static/art/face0.jpg')).toString('base64')
  const io=require('node:fs/promises')
  const copy=io.copyFile
  let changed=false
  // 在数据库副本完成、复制旧文件之前提交一次真实换图，不依赖定时等待。
  t.mock.method(io,'copyFile',async (source,...args)=>{
    if (!changed && source===original) {
      changed=true
      await send(owner,'record',{item,rev,data,text:'新照片',image:next})
      assert.equal(fs.existsSync(original),false)
    }
    return copy(source,...args)
  })
  const folder=await snapshot(dir)
  assert.ok(changed)
  assert.ok(fs.existsSync(before))
  assert.deepEqual(fs.readdirSync(path.join(dir,'backups')).sort(),(await history(dir)).snapshots.reverse())
  const restored=await createLocal(folder)
  try {
    const page=await restored.run(owner,{op:'diaryPage',room,ids:[item]})
    assert.equal(page.entries[item].text,'新照片')
    const file=path.basename(page.photos[item].split('?')[0])
    assert.deepEqual(fs.readdirSync(path.join(folder,'photos')),[file])
    assert.deepEqual(fs.readFileSync(path.join(folder,'photos',file)),fs.readFileSync(path.join(dir,'photos',file)))
  } finally { await restored.close() }
})

test('原图确实丢失时备份报错，保留可用快照并清理临时目录',async t=>{
  const {dir,owner,send,files}=await setup(t)
  await send(owner,'record',{data,image})
  const before=await snapshot(dir)
  fs.unlinkSync(path.join(dir,'photos',files()[0]))
  await assert.rejects(snapshot(dir),{code:'ENOENT'})
  assert.deepEqual(fs.readdirSync(path.join(dir,'backups')),[path.basename(before)])
})

test('关联当天小聚不提前散席，专属请柬和回忆按赴约权限读取',async t=>{
  const {owner,send,join}=await setup(t)
  const guest=id('u'),friend=id('u')
  await join(guest)
  await join(friend)
  const plan={...data,scope:'private',title:'大家一起吃火锅',invited:[guest]}
  const create=async date=>(await send(owner,'createMeal',{data:{...plan,date}})).meal.id
  const later=await create(day(1))
  await assert.rejects(send(owner,'remember',{meal:later,text:'还没吃呢'}),/当天/)
  const meal=await create(day())
  const read=uid=>send(uid,'diaryPage',{ids:[meal]})
  const saved=await send(owner,'remember',{meal,text:'第一张合照',image})
  assert.equal(saved.firstRecord,true)
  assert.equal(saved.meal.stage,'open')
  assert.equal(saved.kitchen.diary,undefined)
  assert.deepEqual(await read(friend),{entries:{},photos:{}})
  assert.deepEqual(await read(guest),{entries:{},photos:{}})
  await assert.rejects(send(guest,'remember',{meal,text:'还没赴约'}),/赴约/)
  await send(guest,'respond',{meal,answer:'yes'})
  assert.equal((await read(guest)).entries[meal].text,'第一张合照')
  assert.ok((await read(guest)).photos[meal])
  await send(guest,'remember',{meal,text:'还是那么好吃'})
  assert.equal((await read(owner)).entries[meal].text,'还是那么好吃')
  await assert.rejects(send(owner,'cancelMeal',{meal}),/已有回忆/)
  await send(guest,'respond',{meal,answer:'no'})
  assert.deepEqual(await read(guest),{entries:{},photos:{}})
})
