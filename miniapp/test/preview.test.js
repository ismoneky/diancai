const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const previewBundle=require('../scripts/bundle-preview')

// 运行与小程序相同的浏览器模块，不启动本机服务，也不提供微信登录或网络接口。
const root=path.resolve(__dirname,'..')
const bundle=previewBundle(root,require('esbuild'))
const moduleReady=bundle.load.call({addWatchFile(){}},path.resolve(root,'api/preview-store.js'))
  .then(async code=>{
    assert.doesNotMatch(code,/node:crypto|127\.0\.0\.1|WX_APP_SECRET/)
    return (await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default
  })

function device(){
  let data
  return {read:()=>data,write:value=>{data=value}}
}

test('微信单机包里第一页日记只需一张照片，重开仍可读，写入失败保留原图',async()=>{
  const {createPreview}=await moduleReady
  const local=device(),removed=[]
  local.storePhoto=async path=>'wxfile://stored/'+path
  local.deletePhoto=path=>removed.push(path)
  const run=createPreview(local)
  const {kitchen:{id:room}}=await run({op:'state'})
  const data={date:'2024-02-29',time:'08:20'}
  const saved=await run({op:'record',room,data,image:'breakfast.jpg'})
  assert.equal(saved.firstRecord,true)
  const [{id:item,rev}]=saved.kitchen.diary
  const read=()=>createPreview(local)({op:'diaryPage',room,ids:[item]})
  assert.equal((await read()).photos[item],'wxfile://stored/breakfast.jpg')
  const write=local.write
  local.write=()=>{throw new Error('设备空间不足')}
  await assert.rejects(run({op:'record',room,item,rev,data,image:'new.jpg'}),/空间不足/)
  assert.deepEqual(removed,['wxfile://stored/new.jpg'])
  assert.equal((await read()).photos[item],'wxfile://stored/breakfast.jpg')
  local.write=write
  await run({op:'deleteRecord',room,item,rev})
  assert.deepEqual(removed,['wxfile://stored/new.jpg','wxfile://stored/breakfast.jpg'])
  assert.deepEqual((await read()).entries,{})
})

test('旧体验厨房继续保留原来的小聚和愿望，新设备独立从空白日记开始',async()=>{
  const {createPreview}=await moduleReady
  const local=device()
  const run=createPreview(local,{demo:true})
  const {kitchen,me,settings}=await run({op:'state'})
  assert.equal(kitchen.name,'梧桐小院')
  assert.equal(kitchen.owner,me.id)
  assert.equal(kitchen.recipes.length,12)
  assert.equal(kitchen.events.length,5)
  assert.equal(kitchen.wishes.length,3)
  assert.equal(settings.online,false)
  assert.equal(kitchen.invite,'')
  const room=kitchen.id
  const meal=kitchen.events.find(e=>e.stage==='open' && e.host===me.id).id
  await run({op:'addDish',room,meal,data:{name:'试做的菜',ingredients:'芦笋 3根'}})
  await run({op:'wish',room,name:'桂花糕'})
  const reopened=await createPreview(local)({op:'state',room,meal})
  assert.ok(reopened.meal.list.some(row=>row.name==='芦笋' && row.amount===3))
  assert.equal(reopened.kitchen.recipes.length,12)
  assert.equal(reopened.kitchen.wishes[0].name,'桂花糕')
  const other=await createPreview(device())({op:'state'})
  assert.equal(other.kitchen.wishes.length,0)
  assert.equal(other.kitchen.events.length,0)
  assert.equal(Object.keys(other.kitchen.members).length,1)
  assert.notEqual(other.kitchen.id,room)
})

test('微信体验包拒绝联网与跨设备操作，保存失败时保留原数据',async()=>{
  const {createPreview}=await moduleReady
  const local=device()
  const run=createPreview(local)
  const {kitchen:{id:room}}=await run({op:'state'})
  const before=local.read()
  for(const op of ['join','previewJoin','rotate','lookup','search']){
    await assert.rejects(run({op,room}),/单机体验/)
  }
  local.write=()=>{throw new Error('空间不足')}
  await assert.rejects(run({op:'rename',room,name:'改名'}),/空间不足/)
  assert.equal(local.read(),before)
  assert.equal((await run({op:'state'})).kitchen.name,'我的小家')
})
