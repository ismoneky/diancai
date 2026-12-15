const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const os=require('node:os')
const {once}=require('node:events')
const {DatabaseSync}=require('node:sqlite')
const {createServer}=require('../server')
const {uidFor}=require('../server/auth')
const {snapshot}=require('../server/backup')

const appId='wx-test'
const wxId=name=>uidFor(appId+'/'+name)
const wxOptions={production:true,appId,appSecret:'test-secret',admins:[wxId('root')],
  exchange:async code=>['owner','guest','root','host'].includes(code)?code:null}
async function setup(t,options={}) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sishi-api-'))
  const service=createServer({dir,...wxOptions,...options})
  const server=service.app.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve))
    service.close()
    fs.rmSync(dir,{recursive:true,force:true})
  })
  const url='http://127.0.0.1:'+server.address().port
  async function post(endpoint,data={},credentials={},status=200) {
    const res=await fetch(url+'/api/'+endpoint,{method:'POST',headers:{
      'content-type':'application/json','x-sishi':'web',...credentials
    },body:JSON.stringify(data)})
    const result=await res.json()
    assert.equal(res.status,status,endpoint+' '+(result.error || data.op || ''))
    return {...result,cookie:res.headers.get('set-cookie')}
  }
  async function account(code) {
    const {token}=await post('session',{code,uid:wxId('root')})
    const auth={authorization:'Bearer '+token}
    const mini=(op,p={},status)=>post('sishi',{op,...p},auth,status)
    return {mini,auth,token}
  }
  async function browser(auth) {
    const {scan,key}=await post('auth/qr')
    await post('confirm',{scan},auth)
    const {cookie}=await post('auth/poll',{key})
    const credentials={cookie:cookie.split(';')[0]}
    const web=(op,p={},status)=>post('admin',{op,...p},credentials,status)
    return {credentials,web}
  }
  return {post,account,browser,url,dir,run:service.run}
}

test('正式环境不允许演示登录，忽略伪造身份，扫码必须手机确认且不能重放',async t=>{
  assert.throws(()=>createServer({production:true}),/WX_APP/)
  const {post,account}=await setup(t,{seed:true})
  await post('session',{}, {},400)
  await post('session',{code:'wrong',openid:'root'}, {},400)
  await post('auth/local',{}, {},404)
  await post('sishi',{op:'state'},{authorization:'Bearer '+'0'.repeat(64)},401)
  const {auth,mini,token}=await account('guest')
  const state=await mini('state',{uid:wxId('root')})
  assert.equal(state.me.id,wxId('guest'))
  assert.equal(state.kitchen,null)
  await post('admin',{op:'init'},auth,401)
  const {scan,key}=await post('auth/qr')
  assert.notEqual(scan,key)
  assert.equal((await post('auth/poll',{key})).waiting,true)
  assert.equal((await post('auth/poll',{key:scan})).expired,true)
  await post('confirm',{scan},{},401)
  await post('confirm',{scan},auth)
  await post('confirm',{scan},auth,400)
  const {cookie}=await post('auth/poll',{key})
  assert.match(cookie,/HttpOnly/)
  assert.match(cookie,/SameSite=Strict/)
  assert.match(cookie,/Secure/)
  assert.ok(!cookie.includes(token))
  assert.equal((await post('auth/poll',{key})).expired,true)
  const headers={cookie:cookie.split(';')[0]}
  assert.equal((await post('admin',{op:'init'},headers)).platform,false)
  await post('admin',{op:'overview'},headers,400)
  await post('admin',{op:'backup'},headers,400)
  await post('admin',{op:'init'},{...headers,'x-sishi':''},403)
  await post('auth/logout',{},headers)
  await post('admin',{op:'init'},headers,401)
})

test('工作台按创建人隔离，平台只能查摘要，专属邀约对未获邀的厨房创建人仍不可见',async t=>{
  const {account,browser}=await setup(t)
  const alice=await account('owner'), guest=await account('guest'),admin=await account('root')
  await alice.mini('profile',{data:{name:'阿满',avoid:'花生'}})
  const {kitchen:k}=await alice.mini('createKitchen',{name:'小屋'})
  const room=k.id
  await guest.mini('profile',{data:{name:'好友'}})
  await guest.mini('join',{invitation:room+'.'+k.invite})
  const {web}=await browser(alice.auth)
  const visitor=(await browser(guest.auth)).web
  assert.equal((await visitor('init')).rooms.length,0)
  await visitor('state',{room},400)
  await visitor('saveRecipe',{room,data:{name:'不可以'}},400)
  await web('member',{room,uid:wxId('guest'),role:'family'})
  const {meal}=await guest.mini('createMeal',{room,data:{
    title:'惊喜',date:'2026-12-20',time:'18:00',place:'小院',scope:'private',invited:[],theme:'garden'
  }})
  assert.equal((await web('state',{room})).kitchen.events.length,0)
  await web('state',{room,meal:meal.id},400)
  const platform=(await browser(admin.auth)).web
  await platform('state',{room},400)
  const all=await platform('overview')
  assert.doesNotMatch(JSON.stringify(all),/花生|惊喜|invite|answers|members|taste/)
  await platform('status',{id:wxId('root'),disabled:true},400)
  await platform('status',{id:wxId('guest'),disabled:true})
  await guest.mini('state',{},400)
  await visitor('init',{},401)
  await platform('status',{id:room,disabled:true})
  assert.equal((await alice.mini('state')).kitchen,null)
  await web('state',{room},400)
  await platform('status',{id:room,disabled:false})
  assert.equal((await web('state',{room})).kitchen.name,'小屋')
})

test('公共库按创建时复制，批量写入原子提交，关闭联网与创建、可选头像和主题在服务端生效',async t=>{
  const {account,browser}=await setup(t)
  const owner=await account('owner')
  await owner.mini('profile',{data:{name:'小满'}})
  const {web}=await browser(owner.auth)
  const platform=(await browser((await account('root')).auth)).web
  let {config}=await platform('savePublic',{data:{name:'公用配方',category:'素菜'}})
  const {kitchen}=await owner.mini('createKitchen',{starter:true,name:'小院'})
  const room=kitchen.id
  const r=config.recipes[0]
  assert.equal(kitchen.recipes[0].name,'公用配方')
  assert.notEqual(kitchen.recipes[0].id,r.id)
  const updated=await platform('savePublic',{recipeId:r.id,rev:r.rev,data:{...r,name:'改版'}})
  assert.equal((await web('state',{room})).kitchen.recipes[0].name,'公用配方')
  await web('batchRecipes',{room,items:[{name:'小面'},{name:'小 面'}]},400)
  assert.equal((await owner.mini('state')).kitchen.recipes.length,kitchen.recipes.length)
  await web('batchRecipes',{room,items:[{name:'小面'},{name:'烤鸭'}]})
  assert.equal((await owner.mini('state')).kitchen.recipes.length,kitchen.recipes.length+2)
  await platform('settings',{data:config},400)
  await platform('settings',{data:{...updated.config,avatars:[1],themes:['moon'],allowCreate:false,online:false,notice:'周末见'}})
  assert.equal((await owner.mini('state')).settings.notice,'周末见')
  await owner.mini('profile',{data:{name:'小满',avatar:2}},400)
  await owner.mini('createKitchen',{name:'新厨房'},400)
  await owner.mini('createMeal',{room,data:{theme:'garden'}},400)
  await owner.mini('lookup',{room,index:1},400)
  await web('search',{room,q:'鱼'},400)
})

test('封面与回忆带限时签名，快照可恢复菜谱和两类文件，备份不含会话',async t=>{
  const {dir,url,account,browser}=await setup(t)
  const {mini,auth}=await account('owner')
  await mini('profile',{data:{name:'小满'}})
  const room=(await mini('createKitchen',{name:'小院'})).kitchen.id
  const {web}=await browser(auth)
  const imageData=fs.readFileSync(path.join(__dirname,'../static/art/face0.jpg')).toString('base64')
  await mini('saveRecipe',{room,data:{name:'错误',image:'cover-'+'a'.repeat(44)}},400)
  const result=await web('saveRecipe',{room,data:{name:'新菜谱'},imageData})
  const r=result.kitchen.recipes[0]
  assert.equal((await mini('state')).kitchen.recipes[0].image,r.image)
  const meal=(await mini('createMeal',{room,data:{
    title:'聚餐',date:'2026-12-20',time:'18:00',place:'小院',scope:'friends',theme:'garden'
  }})).meal.id
  await mini('addDish',{room,meal,from:room,recipeId:r.id})
  await mini('stage',{room,meal,stage:'fixed'})
  await mini('stage',{room,meal,stage:'done'})
  await mini('remember',{room,meal,image:imageData})
  const photos=(await mini('photos',{room,meal})).photos
  for (const signed of [result.coverURLs[r.image],Object.values(photos)[0]]) {
    assert.equal((await fetch(url+signed)).status,200)
    assert.equal((await fetch(url+signed.split('?')[0])).status,403)
    assert.equal((await fetch(url+signed.replace(/until=\d+/,'until=1'))).status,403)
  }
  const copied=await snapshot(dir)
  for (const folder of ['photos','covers']) assert.equal(fs.readdirSync(path.join(copied,folder)).length,1)
  const database=new DatabaseSync(path.join(copied,'sishi.db'),{readOnly:true})
  assert.equal(database.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name='sessions'").get().n,0)
  database.close()
  const restored=createServer({dir:copied,...wxOptions})
  try {
    assert.equal((await restored.run(wxId('owner'),{op:'state'})).kitchen.recipes[0].name,'新菜谱')
  } finally {restored.close()}
})
