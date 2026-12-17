const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const os=require('node:os')
const {DatabaseSync}=require('node:sqlite')
const {execFileSync}=require('node:child_process')
const {createServer}=require('../dist/main')
const {uidFor}=require('../dist/modules/auth/auth.service')
const {snapshot}=require('../dist/backup')
const {samplePhoto}=require('./local')

const appId='wx-test'
const wxId=name=>uidFor(appId+'/'+name)
test('备份命令默认和正式服务读同一个库，预览库需要显式指定，DATA_DIR 优先',async t=>{
  const cwd=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'sishi-backup-cli-')))
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}))
  fs.cpSync(path.resolve(__dirname,'../dist'),path.join(cwd,'dist'),{recursive:true})
  for (const folder of ['data','data/production','external']) {
    const service=await createServer({dir:path.join(cwd,folder),production:false})
    await service.close()
  }
  function backup(args=[],env={}) {
    const output=execFileSync(process.execPath,['dist/backup.js',...args],{
      cwd,env:{NODE_NO_WARNINGS:'1',...env},encoding:'utf8',stdio:['ignore','pipe','pipe']
    }).trim()
    assert.ok(fs.existsSync(path.join(output,'sishi.db')))
    return path.relative(cwd,path.dirname(output))
  }
  assert.equal(backup(),path.join('data','production','backups'))
  assert.equal(backup(['--local']),path.join('data','backups'))
  assert.equal(backup([],{DATA_DIR:path.join(cwd,'external')}),path.join('external','backups'))
})

const wxOptions={production:true,appId,appSecret:'test-secret',admins:[wxId('root')],
  exchange:async code=>['owner','guest','root','host'].includes(code)?code:null}
async function setup(t,options={}) {
  const dir=options.dir || fs.mkdtempSync(path.join(os.tmpdir(),'sishi-api-'))
  const service=await createServer({dir,...wxOptions,...options})
  const server=await service.app.listen(0,'127.0.0.1')
  t.after(async()=>{
    await service.close()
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

test('健康检查不需要微信登录，无法读取业务库时返回 503，响应不包含内部信息',async t=>{
  const {url,dir}=await setup(t)
  const probe=()=>fetch(url+'/healthz')
  const ok=await probe()
  assert.equal(ok.status,200)
  assert.equal(ok.headers.get('cache-control'),'no-store')
  assert.equal(ok.headers.get('set-cookie'),null)
  assert.deepEqual(await ok.json(),{status:'ok'})
  const db=new DatabaseSync(path.join(dir,'sishi.db'))
  try { db.exec('ALTER TABLE docs RENAME TO unavailable') } finally { db.close() }
  const failed=await probe()
  assert.equal(failed.status,503)
  assert.equal(failed.headers.get('cache-control'),'no-store')
  assert.deepEqual(await failed.json(),{status:'unavailable'})
})

test('旧会话重新验证微信，保留旧厨房、待确认请柬和用户编号，重启不会重复迁移',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sishi-upgrade-'))
  const old=new DatabaseSync(path.join(dir,'sishi.db'))
  const uid=wxId('owner'),guest=wxId('guest'),room='k'+'1'.repeat(18),meal='e'+'2'.repeat(18)
  const token='a'.repeat(64)
  const entry={id:meal,title:'火锅',stage:'open',date:'2027-01-02',time:'18:30',theme:'garden',
    scope:'private',host:uid,answers:{[uid]:'yes'},invited:[],guests:{},people:[uid],rev:2}
  old.exec('CREATE TABLE docs(id TEXT PRIMARY KEY,value TEXT); CREATE TABLE sessions(hash TEXT PRIMARY KEY,uid TEXT,kind TEXT,expires INTEGER)')
  old.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(require('node:crypto').createHash('sha256').update(token).digest('hex'),uid,'wx',Date.now()+60000)
  for (const row of [
    {id:uid,name:'小满',avatar:1,rooms:[room]}, {id:guest,name:'小米',avatar:2,rooms:[],visits:[{room,meal}]},
    {id:room,name:'老屋',owner:uid,members:{[uid]:{id:uid,role:'owner'}},recipes:[],events:[entry]},
    {...entry,kitchen:room,place:'家里',guestPass:'test',requests:[{id:guest,name:'小米',avatar:2}],
      dishes:[],shopping:{},extra:[],memories:[],rating:{}}
  ]) old.prepare('INSERT INTO docs VALUES(?,?)').run(row.id,JSON.stringify(row))
  old.close()
  const first=await createServer({...wxOptions,dir})
  try {
    const server=await first.app.listen(0,'127.0.0.1')
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/sishi',{method:'POST',
      headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:'{"op":"state"}'})
    assert.equal(response.status,401)
  } finally { await first.close() }
  const {account}=await setup(t,{dir})
  const user=await account('owner'),visitor=await account('guest')
  const initial=await user.mini('state',{room,meal})
  assert.equal(initial.me.id,uid)
  assert.equal(initial.me.name,'小满')
  assert.equal(initial.rooms.length,1)
  assert.equal(initial.meal.requests[0].name,'小米')
  await visitor.mini('state',{room,meal},400)
  await user.mini('reviewSeat',{room,meal,uid:guest,accept:true})
  assert.equal((await visitor.mini('state',{room,meal})).meal.place,'家里')
  assert.equal((await visitor.mini('state')).rooms.length,0)
})

test('微信登录先建立唯一账号，未打开任何业务页面也能扫码，身份标识不会下发',async t=>{
  const {account,browser}=await setup(t,{exchange:async code=>code==='again'?'guest':code})
  const admin=(await browser((await account('root')).auth)).web
  const [first,again]=await Promise.all([account('guest'),account('again')])
  const {users}=await admin('overview')
  assert.equal(users.length,2)
  const row=users.find(u=>u.id===wxId('guest'))
  assert.equal(row.wechatBound,true)
  assert.ok(row.lastLoginAt>0)
  assert.equal(row.count,0)
  assert.equal((await (await browser(first.auth)).web('init')).me.id,row.id)
  const state=await again.mini('state')
  assert.equal(state.me.id,row.id)
  assert.equal(state.kitchen,null)
  assert.doesNotMatch(JSON.stringify([users,state]),/open_?id|union_?id|wx-test|guest/i)
})

test('测试与正式各跑一份服务时，同一微信用户的厨房、会话和扫码确认彼此独立',async t=>{
  const trial=await setup(t),prod=await setup(t)
  const a=await trial.account('owner'),b=await prod.account('owner')
  const first=await a.mini('state',{diaryHome:true})
  await a.mini('profile',{data:{name:'体验账号'}})
  const second=await b.mini('state',{diaryHome:true})
  assert.equal(first.me.id,second.me.id)
  assert.notEqual(first.kitchen.id,second.kitchen.id)
  assert.notEqual(second.me.name,'体验账号')
  await prod.post('sishi',{op:'state'},a.auth,401)
  await trial.post('sishi',{op:'state'},b.auth,401)
  const {scan,key}=await trial.post('auth/qr')
  await prod.post('confirm',{scan},b.auth,400)
  assert.equal((await trial.post('auth/poll',{key})).waiting,true)
  await trial.post('confirm',{scan},a.auth)
  assert.ok((await trial.post('auth/poll',{key})).cookie)
})

async function guestTable(t) {
  const {account,browser,url,dir}=await setup(t)
  const owner=(await account('owner')).mini
  const guest=(await account('guest')).mini
  const other=(await account('host')).mini
  await owner('profile',{data:{name:'小满'}})
  const {kitchen}=await owner('state',{diaryHome:true})
  const room=kitchen.id
  const data={title:'周六吃火锅',date:'2024-02-29',time:'18:30',place:'小满家',
    message:'【见面地点】\n地址：一号楼二单元',theme:'hotpot',scope:'private'}
  const {meal}=await owner('createMeal',{room,data})
  const table={room,meal:meal.id}
  const ticket={...table,pass:meal.guestPass}
  return {owner,guest,other,kitchen,data,table,ticket,url,dir,account,browser}
}

test('新用户先预览厨房，再把资料和加入请求一次提交。失效、重试和同名不会串号',async t=>{
  const {guest,owner,table,kitchen}=await guestTable(t)
  const invitation=table.room+'.'+kitchen.invite
  const preview=await guest('previewJoin',{invitation})
  assert.equal(preview.joined,false)
  assert.equal(preview.name,kitchen.name)
  assert.deepEqual((await guest('state')).rooms,[])
  const profile={wxNickname:'春风',nickname:'小满',avatar:1}
  const updated=await owner('rotate',{room:table.room})
  await guest('join',{invitation,profile},400)
  assert.equal((await guest('state')).me.name,'')
  const fresh=table.room+'.'+updated.kitchen.invite
  const joined=await guest('join',{invitation:fresh,profile})
  assert.equal(joined.me.name,'小满')
  assert.equal(joined.me.id,wxId('guest'))
  assert.equal(joined.rooms.length,1)
  const again=await guest('join',{invitation:fresh,profile:{nickname:'重复提交'}})
  assert.equal(again.me.name,'小满')
  assert.equal(again.rooms.length,1)
  assert.equal(again.kitchen.members[wxId('guest')].role,'friend')
  assert.doesNotMatch(JSON.stringify(await owner('state')),/春风|wxNickname.*春风/)
  await guest('profile',{data:{nickname:'',avatar:1}})
  assert.equal((await guest('state')).me.name,'春风')
  assert.equal((await owner('state')).kitchen.members[wxId('guest')].name,'春风')
})

test('自己填写的名字与默认称呼相同也能正常入厨，只有未填写过的人需要补资料',async t=>{
  const {guest,table,kitchen}=await guestTable(t)
  const {me}=await guest('state',{diaryHome:true})
  assert.equal(me.needsProfile,true)
  const invitation=table.room+'.'+kitchen.invite
  const joined=await guest('join',{invitation,profile:{nickname:'小家主人'}})
  assert.equal(joined.me.needsProfile,false)
  const state=await guest('state',{room:table.room})
  assert.equal(state.me.name,'小家主人')
  assert.equal(state.me.needsProfile,false)
  assert.equal(state.rooms.length,2)
})

test('后台更新后，旧版和缺版本的小程序删除请求都保留新版菜谱',async t=>{
  const {account,browser}=await setup(t)
  const {auth,mini}=await account('owner')
  const {web}=await browser(auth)
  const {kitchen}=await mini('state',{diaryHome:true})
  const room=kitchen.id
  const first=(await mini('saveRecipe',{room,data:{name:'葱油面'}})).kitchen.recipes[0]
  const key={room,recipeId:first.id}
  const updated=await web('saveRecipe',{...key,rev:first.rev,data:{name:'葱油面',steps:'小火熬葱油'}})
  await mini('deleteRecipe',key,400)
  await mini('deleteRecipe',{...key,rev:first.rev},400)
  const fresh=(await mini('state',{room})).kitchen.recipes.find(r=>r.id===first.id)
  assert.equal(fresh.steps,'小火熬葱油')
  assert.equal(fresh.rev,updated.kitchen.recipes[0].rev)
  const removed=await mini('deleteRecipe',{...key,rev:fresh.rev})
  assert.ok(!removed.kitchen.recipes.some(r=>r.id===first.id))
})

test('首次申请可带微信头像，只有自己的头像或预设图可选，工作台与备份保留同一张图',async t=>{
  const {owner,guest,other,ticket,table,url,dir,account,browser}=await guestTable(t)
  const profile={wxNickname:'春风',nickname:'小林',avatarData:await samplePhoto()}
  await guest('requestSeat',{...ticket,profile})
  const view=await owner('state',table)
  const key=view.meal.requests[0].avatar
  assert.match(key,/^avatar-[a-f0-9]{44}$/)
  const file=view.coverURLs[key]
  assert.equal((await fetch(url+file.split('?')[0])).status,403)
  assert.equal((await fetch(url+file)).status,200)
  await other('profile',{data:{name:'小林',avatar:key}},400)
  await guest('profile',{data:{name:'小林',avatarData:'invalid'}},400)
  await guest('requestSeat',{...ticket,profile})
  assert.equal(fs.readdirSync(path.join(dir,'avatars')).length,1)
  const after=await (await account('guest')).mini('state')
  assert.equal(after.me.avatar,key)
  assert.equal(after.me.name,'小林')
  assert.equal(after.me.wxNickname,'春风')
  const admin=await browser((await account('guest')).auth)
  const init=await admin.web('init')
  assert.equal(init.me.avatar,key)
  assert.equal((await fetch(url+init.coverURLs[key])).status,200)
  assert.doesNotMatch(JSON.stringify(view),/春风|avatarData/)
  const backup=await snapshot(dir)
  assert.ok(fs.existsSync(path.join(backup,file.split('?')[0])))
})

test('换回插画头像会清理不再使用的文件，参与记录仍在引用的头像保留',async t=>{
  const {guest,owner,ticket,table,dir}=await guestTable(t)
  const profile={nickname:'小林',avatarData:await samplePhoto()}
  await guest('requestSeat',{...ticket,profile})
  const current=await guest('profile',{data:profile})
  assert.equal(fs.readdirSync(path.join(dir,'avatars')).length,2)
  await guest('profile',{data:{nickname:'小林',avatar:3}})
  const {meal}=await owner('state',table)
  assert.notEqual(meal.requests[0].avatar,current.me.avatar)
  assert.deepEqual(fs.readdirSync(path.join(dir,'avatars')),[meal.requests[0].avatar.slice(7)+'.jpg'])
})

test('新来宾从请柬补全自己的资料，重复申请与重登保留同一申请，不能自选身份',async t=>{
  const {owner,guest,ticket,table,account}=await guestTable(t)
  const profile={wxNickname:'小林',avatar:2}
  const preview=await guest('guestCard',ticket)
  assert.equal(preview.profile.needsProfile,true)
  await guest('requestSeat',{...ticket,pass:'wrong',profile},400)
  assert.equal((await guest('state')).me.name,'')
  await guest('requestSeat',{...ticket,uid:wxId('owner'),profile})
  const again=(await account('guest')).mini
  await again('requestSeat',{...ticket,profile:{nickname:'改名'}})
  const result=await owner('state',table)
  assert.deepEqual(result.meal.requests,[{id:wxId('guest'),name:'小林',avatar:2}])
  const state=await guest('state')
  assert.equal(state.me.name,'小林')
  assert.equal(state.me.needsProfile,false)
  assert.equal(state.kitchen,null)
  assert.deepEqual(state.rooms,[])
  await guest('state',table,400)
})

test('小聚请柬只能申请赴约，发起人确认前不展示地址、菜单、照片或厨房资料',async t=>{
  const {owner,guest,other,kitchen,table,ticket}=await guestTable(t)
  assert.ok(ticket.pass && ticket.pass!==kitchen.invite)
  await guest('guestCard',table,400)
  await guest('guestCard',{...table,pass:kitchen.invite},400)
  const preview=await guest('guestCard',ticket)
  assert.equal(preview.card.host,'小满')
  assert.equal(preview.card.title,'周六吃火锅')
  assert.doesNotMatch(JSON.stringify(preview),/一号楼|小满家|recipes|members|answers|guestPass|memories/)
  await guest('requestSeat',{...ticket,name:'小梅'})
  await guest('requestSeat',{...ticket,name:'小梅'})
  assert.equal((await guest('guestCard',ticket)).status,'pending')
  assert.equal((await guest('guestCard',table)).status,'pending')
  assert.deepEqual((await owner('guestCard',ticket)),{status:'admitted',member:true,coverURLs:{},cookie:null})
  await guest('state',table,400)
  assert.deepEqual((await guest('state')).rooms,[])
  const {meal}=await owner('state',table)
  assert.deepEqual(meal.requests.map(m=>m.name),['小梅'])
  assert.equal(meal.answers[wxId('guest')],undefined)
  assert.doesNotMatch(JSON.stringify(await other('guestCard',ticket)),/小梅/)
  await other('reviewSeat',{...table,uid:wxId('guest'),accept:true},400)
})

async function editInvitation(owner,table,data) {
  const {meal}=await owner('state',table)
  return owner('editMeal',{...table,inviteRev:meal.inviteRev,data})
}

async function takeSeat(tableSet) {
  const {owner,guest,table,ticket}=tableSet
  await guest('requestSeat',{...ticket,name:'小梅'})
  return owner('reviewSeat',{...table,uid:wxId('guest'),accept:true})
}

test('确认来宾只给本场权限，不加入厨房，来宾可以点菜但看不到其他成员和日记',async t=>{
  const ctx=await guestTable(t)
  const {owner,guest,other,table,ticket,kitchen,data}=ctx
  const {room}=table
  await other('profile',{data:{name:'没来的人',avoid:'花生'}})
  await other('join',{invitation:room+'.'+kitchen.invite})
  const dinner=await owner('createMeal',{room,data:{...data,title:'家庭晚餐',scope:'friends'}})
  const record=await owner('record',{room,data,text:'两个人的旅行'})
  await owner('wish',{room,name:'许愿的菜'})
  const confirmed=await takeSeat(ctx)
  assert.equal(confirmed.meal.requests.length,0)
  assert.equal(confirmed.kitchen.members[wxId('guest')],undefined)
  assert.ok(confirmed.kitchen.events.find(m=>m.id===table.meal).people.includes(wxId('guest')))
  assert.equal((await guest('guestCard',ticket)).status,'admitted')
  const view=await guest('state',table)
  assert.deepEqual(view.rooms,[])
  assert.equal(view.kitchen.guest,true)
  assert.equal(view.meal.guests[wxId('guest')].name,'小梅')
  assert.equal(view.meal.answers[wxId('guest')],'yes')
  assert.match(view.meal.message,/一号楼/)
  assert.deepEqual(view.kitchen.events.map(row=>row.id),[table.meal])
  assert.doesNotMatch(JSON.stringify(view),/没来的人|花生|许愿的菜|家庭晚餐|guestPass|requests/)
  assert.equal(JSON.stringify(view).includes(kitchen.invite),false)
  assert.equal(JSON.stringify(view).includes(record.kitchen.diary[0].id),false)
  assert.equal((await guest('state',{room})).kitchen,null)
  await guest('state',{room,meal:dinner.meal.id},400)
  for (const op of ['diaryPage','recipes','saveRecipe','wish','createMeal','stage','publicMemory','member','reviewSeat']) {
    await guest(op,{...table,ids:[record.kitchen.diary[0].id],name:'水饺',stage:'fixed',data},400)
  }
  const dish=kitchen.recipes[0]
  const ordered=await guest('addDish',{...table,from:room,recipeId:dish.id})
  assert.equal(ordered.meal.dishes[0].name,dish.name)
  assert.equal(ordered.meal.dishes[0].author,wxId('guest'))
  await guest('addDish',{...table,data:{name:'煎饺'}})
  const state=await owner('state',table)
  assert.equal(state.meal.dishes.length,2)
  assert.equal(state.meal.guests[wxId('guest')].name,'小梅')
})

test('来宾能从自己的小聚找到申请和旧回忆，散席后新访客不能再加入',async t=>{
  const ctx=await guestTable(t)
  const {guest,owner,other,table,ticket}=ctx
  const myHome=(await guest('state',{diaryHome:true})).kitchen
  await guest('requestSeat',{...ticket,name:'阿梅'})
  const pending=(await guest('visits')).visits
  assert.equal(pending[0].status,'pending')
  assert.equal(pending[0].place,undefined)
  const overview=await owner('state')
  assert.equal(overview.kitchen.events[0].pendingCount,1)
  await takeSeat(ctx)
  assert.deepEqual((await other('visits')).visits,[])
  assert.equal((await guest('visits')).visits[0].status,'admitted')
  await guest('addDish',{...table,data:{name:'圆子'}})
  for (const stage of ['fixed','done']) await owner('stage',{...table,stage})
  const image=await samplePhoto()
  const saved=await guest('remember',{...table,image})
  const photo=saved.meal.memories[0].photo
  const page=await owner('diaryPage',{room:table.room,ids:[table.meal]})
  assert.equal(page.entries[table.meal].author,wxId('guest'))
  await owner('remember',{...table,text:'下次见'})
  const mixed=(await owner('diaryPage',{room:table.room,ids:[table.meal]})).entries[table.meal]
  assert.equal(mixed.author,wxId('owner'))
  assert.equal(mixed.photoAuthor,wxId('guest'))
  const visits=(await guest('visits')).visits
  assert.equal(visits.length,1)
  assert.equal(visits[0].stage,'done')
  assert.equal(visits[0].meal,table.meal)
  assert.equal(visits[0].room,table.room)
  assert.equal((await guest('state')).kitchen.id,myHome.id)
  assert.equal((await guest('state',table)).meal.memories[0].text,'下次见')
  assert.match((await guest('photos',table)).photos[photo],/^\/photos\//)
  assert.equal((await guest('guestCard',ticket)).status,'admitted')
  await other('guestCard',ticket,400)
  await other('requestSeat',{...ticket,name:'新来的人'},400)
  await other('photos',table,400)
  await guest('diaryPage',{room:table.room,ids:[table.meal]},400)
})

test('转发后逐一确认，拒绝、移除与取消均不留下访问权，厨房管理者不能替发起人确认',async t=>{
  const {guest,other,owner,table,ticket,kitchen,data}=await guestTable(t)
  const admin=await other('profile',{data:{name:'家人'}})
  await other('join',{invitation:table.room+'.'+kitchen.invite})
  await owner('member',{room:table.room,uid:admin.me.id,role:'family'})
  await editInvitation(owner,table,{...data,scope:'family'})
  await guest('requestSeat',{...ticket,name:'小梅'})
  const state=await other('state',table)
  assert.equal(state.meal.guestPass,undefined)
  assert.equal(state.meal.requests,undefined)
  assert.equal(state.kitchen.events[0].pendingCount,0)
  const review={...table,uid:wxId('guest'),accept:true}
  await other('reviewSeat',review,400)
  await owner('reviewSeat',{...review,accept:false})
  assert.equal((await guest('guestCard',ticket)).status,'declined')
  await guest('state',table,400)
  assert.deepEqual((await guest('visits')).visits,[])
  const another=await owner('createMeal',{room:table.room,data})
  const next={room:table.room,meal:another.meal.id}
  await guest('guestCard',{...next,pass:ticket.pass},400)
  const second={...next,pass:another.meal.guestPass}
  await guest('requestSeat',{...second,name:'小梅'})
  await owner('reviewSeat',{...review,...next})
  await guest('state',next)
  await owner('removeGuest',{...next,uid:review.uid})
  await guest('state',next,400)
  await guest('photos',next,400)
  assert.deepEqual((await guest('visits')).visits,[])
  await owner('cancelMeal',next)
  await guest('guestCard',second,400)
})

test('自动生成的小聚标题包含地点时，转发请柬和待确认列表都隐藏地点',async t=>{
  const ctx=await guestTable(t)
  const {guest,owner,table,ticket,data}=ctx
  const title='周六，在小满家涮火锅'
  await editInvitation(owner,table,{...data,title,place:'小满家 · 云杉小区'})
  assert.doesNotMatch(JSON.stringify(await guest('guestCard',ticket)),/小满家|云杉|二单元/)
  await guest('requestSeat',{...ticket,name:'阿梅'})
  assert.doesNotMatch(JSON.stringify(await guest('visits')),/小满家|云杉|二单元/)
  await owner('reviewSeat',{...table,uid:wxId('guest'),accept:true})
  assert.equal((await guest('state',table)).meal.title,title)
})

test('没有自己的厨房也可以回看小聚，正式加入后保留原来的邀请，移出厨房后不能借旧身份进入',async t=>{
  const ctx=await guestTable(t)
  const {guest,owner,kitchen,table,ticket}=ctx
  await takeSeat(ctx)
  const initial=await guest('state')
  assert.equal(initial.kitchen,null)
  assert.equal(initial.me.hasVisits,true)
  assert.equal(initial.me.visits,undefined)
  assert.equal((await guest('visits')).visits[0].meal,table.meal)
  await guest('profile',{data:{name:'春风'}})
  await guest('join',{invitation:table.room+'.'+kitchen.invite})
  const joined=await guest('state',table)
  assert.equal(joined.kitchen.members[wxId('guest')].name,'春风')
  assert.ok(joined.kitchen.events[0].people.includes(wxId('guest')))
  assert.equal((await guest('visits')).visits[0].meal,table.meal)
  await owner('member',{room:table.room,uid:wxId('guest'),role:'remove'})
  await guest('state',table,400)
  assert.deepEqual((await guest('visits')).visits,[])
  assert.notEqual((await guest('guestCard',ticket)).status,'admitted')
})

test('来宾入厨后可从专属名单撤邀，旧请柬、日记、照片都不再放行，其他来宾不受影响',async t=>{
  const ctx=await guestTable(t)
  const {guest,other,owner,kitchen,table,ticket,data}=ctx
  const uid=wxId('guest')
  const today={...data,date:new Date(Date.now()+8*3600000).toISOString().slice(0,10)}
  await editInvitation(owner,table,today)
  await takeSeat(ctx)
  await other('requestSeat',{...ticket,name:'阿岚'})
  await owner('reviewSeat',{...table,uid:wxId('host'),accept:true})
  await guest('addDish',{...table,data:{name:'小炒肉'},cook:true})
  await guest('profile',{data:{name:'春风'}})
  await guest('join',{invitation:table.room+'.'+kitchen.invite})
  const image=await samplePhoto()
  const saved=await owner('remember',{...table,image,text:'合照'})
  const photo=saved.meal.memories[0].photo
  const page={room:table.room,ids:[table.meal]}
  assert.ok((await guest('photos',table)).photos[photo])
  assert.ok((await guest('diaryPage',page)).photos[table.meal])
  const updated=await editInvitation(owner,table,{...today,invited:[]})
  await guest('state',table,400)
  await guest('guestCard',ticket,400)
  await guest('photos',table,400)
  assert.deepEqual((await guest('diaryPage',page)).entries,{})
  assert.deepEqual((await guest('visits')).visits,[])
  assert.deepEqual((await guest('state',{room:table.room})).kitchen.events,[])
  assert.deepEqual(saved.meal.invited,[uid])
  assert.equal(saved.meal.guests?.[uid],undefined)
  assert.equal(updated.meal.answers[uid],undefined)
  assert.equal(updated.meal.dishes[0].cook,'')
  assert.deepEqual(updated.meal.dishes[0].fans,[])
  assert.ok((await other('photos',table)).photos[photo])
  assert.equal((await other('guestCard',ticket)).status,'admitted')
  await editInvitation(owner,table,{...today,invited:[uid]})
  assert.equal((await guest('state',table)).meal.answers[uid],undefined)
  await guest('photos',table,400)
})

test('来宾入厨时保留已批准的专属邀请，过期请柬无法把新成员覆盖掉',async t=>{
  const ctx=await guestTable(t)
  const {guest,owner,kitchen,table}=ctx
  const {meal:old}=await takeSeat(ctx)
  await guest('profile',{data:{name:'春风'}})
  await guest('join',{invitation:table.room+'.'+kitchen.invite})
  await owner('editMeal',{...table,inviteRev:old.inviteRev,data:{place:'原地点',invited:[]}},400)
  const updated=await editInvitation(owner,table,{place:'新地点'})
  assert.deepEqual(updated.meal.invited,[wxId('guest')])
  assert.equal((await guest('state',table)).meal.place,'新地点')
})

test('只邀家人时已批准的朋友入厨后只保留本场，发起人仍可移除该席位',async t=>{
  const ctx=await guestTable(t)
  const {owner,guest,kitchen,table,data}=ctx
  const uid=wxId('guest')
  const family={...data,scope:'family'}
  await editInvitation(owner,table,family)
  await takeSeat(ctx)
  await guest('profile',{data:{name:'春风'}})
  await guest('join',{invitation:table.room+'.'+kitchen.invite})
  await editInvitation(owner,table,{...family,title:'换个时间小聚'})
  const second=await owner('createMeal',{room:table.room,data:{...family,invited:[uid]}})
  assert.equal((await guest('state',table)).meal.answers[uid],'yes')
  await guest('state',{room:table.room,meal:second.meal.id},400)
  await owner('removeGuest',{...table,uid})
  await guest('state',table,400)
  assert.deepEqual((await guest('visits')).visits,[])
})

test('旧版数据同时保留了来宾和成员身份时，以专属名单为准',async t=>{
  const ctx=await guestTable(t)
  const {owner,guest,kitchen,table,ticket,dir}=ctx
  await takeSeat(ctx)
  await guest('profile',{data:{name:'春风'}})
  await guest('join',{invitation:table.room+'.'+kitchen.invite})
  // 还原旧版未清理的双重身份，同时覆盖详情和厨房日历的历史数据。
  const db=new DatabaseSync(path.join(dir,'sishi.db'))
  try {
    const uid=wxId('guest')
    for (const id of [table.room,table.meal]) {
      const doc=JSON.parse(db.prepare('SELECT value FROM docs WHERE id=?').get(id).value)
      const meal=id===table.room?doc.events[0]:doc
      meal.invited=[]
      meal.guests={[uid]:{id:uid,name:'小梅',avatar:0}}
      db.prepare('UPDATE docs SET value=? WHERE id=?').run(JSON.stringify(doc),id)
    }
  } finally { db.close() }
  await guest('state',table,400)
  await guest('guestCard',ticket,400)
  assert.deepEqual((await guest('visits')).visits,[])
  assert.deepEqual((await guest('state')).kitchen.events,[])
  const edited=await editInvitation(owner,table,ctx.data)
  assert.deepEqual(edited.meal.guests,{})
})

test('撤邀后先前从小聚和日记拿到的照片地址都失效，其他人的地址仍可用',async t=>{
  const ctx=await guestTable(t)
  const {owner,guest,url,kitchen,table,data}=ctx
  const uid=wxId('guest')
  await guest('profile',{data:{name:'小梅'}})
  await guest('join',{invitation:table.room+'.'+kitchen.invite})
  const today={...data,date:new Date(Date.now()+8*3600000).toISOString().slice(0,10)}
  await editInvitation(owner,table,{...today,invited:[uid]})
  await guest('respond',{...table,answer:'yes'})
  const image=await samplePhoto()
  const saved=await owner('remember',{...table,image})
  const photo=saved.meal.memories[0].photo
  const original=(await owner('photos',table)).photos[photo]
  const fromMeal=(await guest('photos',table)).photos[photo]
  const fromDiary=(await guest('diaryPage',{room:table.room,ids:[table.meal]})).photos[table.meal]
  for (const link of [fromMeal,fromDiary]) assert.equal((await fetch(url+link)).status,200)
  await editInvitation(owner,table,{...today,invited:[]})
  for (const link of [fromMeal,fromDiary]) assert.equal((await fetch(url+link)).status,403)
  assert.equal((await fetch(url+original)).status,200)
})

test('删除来宾、移出厨房后各自旧照片地址失效，日记仍可由作者读取',async t=>{
  const ctx=await guestTable(t)
  const {owner,guest,other,kitchen,table,data,url}=ctx
  const room=table.room
  const today={...data,date:new Date(Date.now()+8*3600000).toISOString().slice(0,10)}
  const image=await samplePhoto()
  await editInvitation(owner,table,today)
  await takeSeat(ctx)
  await owner('remember',{...table,image})
  const signed=Object.values((await guest('photos',table)).photos)[0]
  assert.equal((await fetch(url+signed)).status,200)
  await owner('removeGuest',{...table,uid:wxId('guest')})
  assert.equal((await fetch(url+signed)).status,403)

  await other('profile',{data:{name:'春风'}})
  await other('join',{invitation:room+'.'+kitchen.invite})
  const item=(await owner('record',{room,data:today,image})).kitchen.diary[0].id
  const page={room,ids:[item]}
  const mine=(await owner('diaryPage',page)).photos[item]
  const theirs=(await other('diaryPage',page)).photos[item]
  assert.equal((await fetch(url+theirs)).status,200)
  await owner('member',{room,uid:wxId('host'),role:'remove'})
  assert.equal((await fetch(url+theirs)).status,403)
  assert.equal((await fetch(url+mine)).status,200)
})

test('正式环境不允许演示登录，忽略伪造身份，扫码必须手机确认且不能重放',async t=>{
  await assert.rejects(()=>createServer({production:true}),/WX_APP/)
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
  const imageData=await samplePhoto()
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
  const restored=await createServer({dir:copied,...wxOptions})
  try {
    assert.equal((await restored.run(wxId('owner'),{op:'state'})).kitchen.recipes[0].name,'新菜谱')
  } finally {await restored.close()}
})
