const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {build}=require('esbuild')
const {readFileSync}=require('node:fs')
const {parse,compileScript}=require('vue/compiler-sfc')
const {createRenderer}=require('vue')
const {documents}=require('../../server/src/domain/service')
const {execute}=require('../../server/src/domain/actions')
const {id}=require('../../server/src/domain/model')

// 同一台设备换环境或登录账号。经过真实的前端入口与业务规则，替代微信存储和网络。
async function openApp(uni,origin,{album=false,testOrigin,envVersion,dialog=false,card=false,wxApi={}}={}) {
  const root=path.resolve(__dirname,'..')
  const components=album ? "export {default as Book} from './components/MemoryBook.vue';export {default as Photos} from './components/Memories.vue'" : ''
  const output=await build({
    absWorkingDir:root,stdin:{contents:"export * from './stores/index';export {photoURL} from './api';"+components+
      (dialog?";export {default as QuickDialog} from './components/QuickDialog.vue'":"")+
      (card?";export {default as Card} from './pages/dinner/card.vue'":""),resolveDir:root},
    bundle:true,platform:'node',write:false,
    external:['vue'],alias:{'@':root,'sishi-transport':path.join(root,'api/live.js')},
    plugins:[{name:'vue',setup(build){
      if (card) {
        build.onResolve({filter:/^@dcloudio\/uni-app$/},()=>({path:'uni',namespace:'mock'}))
        build.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:
          ['onLoad','onShow','onHide','onUnload','onShareAppMessage'].map(k=>'export const '+k+'=fn=>uni.'+k+'=fn').join(';')}))
      }
      build.onLoad({filter:/\.vue$/},({path:filename})=>{
        const {descriptor}=parse(readFileSync(filename,'utf8'),{filename})
        return {contents:compileScript(descriptor,{id:filename,inlineTemplate:true,
          templateOptions:{compilerOptions:{isCustomElement:tag=>/^[a-z]/.test(tag)}}}).content}
      })
    }}],
    define:{'import.meta.env':JSON.stringify({VITE_API_ORIGIN:origin,VITE_TEST_API_ORIGIN:testOrigin})}
  })
  const app={exports:{}}
  const wx={getAccountInfoSync:()=>({miniProgram:{envVersion}}),...wxApi}
  new Function('require','module','uni','wx',output.outputFiles[0].text)(require,app,uni,wx)
  return app.exports
}

test('同一微信包按运行版本连接服务，令牌、照片、厨房和离线记录相互隔离',async()=>{
  const prod='https://api.example.com',testOrigin='https://test.example.com'
  const cache=new Map(),calls=[]
  let offline=false
  const device={
    getStorageSync:key=>cache.get(key),setStorageSync:(key,value)=>cache.set(key,value),
    login:async()=>({code:'test'}),
    request({url,data,header,success,fail}){
      const origin=new URL(url).origin
      calls.push({url,token:header.authorization,room:data.preferredRoom})
      if (offline) return fail()
      const result=url.endsWith('/session') ? {token:origin} : {
        me:{id:'u'},kitchen:{id:origin,events:[]},rooms:[],coverURLs:{cover:'/covers/sample'}
      }
      success({statusCode:200,data:result})
    }
  }
  const open=envVersion=>openApp(device,prod,{testOrigin,envVersion})
  for(const [version,origin] of [['trial',testOrigin],['release',prod],['develop',testOrigin]]) {
    const app=await open(version)
    await app.loadState()
    assert.deepEqual(calls.at(-1),{url:origin+'/api/sishi',token:'Bearer '+origin,room:version==='develop'?testOrigin:''})
    assert.equal(app.photoURL('/photos/sample'),origin+'/photos/sample')
    assert.equal(app.photo('cover'),origin+'/covers/sample')
  }
  assert.equal(calls.filter(c=>c.url.endsWith('/session')).length,2)
  offline=true
  for(const [version,origin] of [['trial',testOrigin],['release',prod]]) {
    const app=await open(version)
    await app.loadState()
    assert.equal(app.s.offline,true)
    assert.equal(app.s.kitchen.id,origin)
    assert.equal(calls.at(-1).url,origin+'/api/sishi')
  }
  const count=calls.length
  const unknown=await open('unknown')
  await assert.rejects(unknown.loadState(),/版本/)
  assert.equal(calls.length,count)
})

test('从分享链接冷启动，令牌失效后先重新微信登录，保留原邀请码，确认前不写入关系',async()=>{
  const origin='https://test.example.com', invitation='k'+'1'.repeat(18)+'.'+'2'.repeat(20)
  const cache=new Map([['ss-session-'+origin,'expired']]),calls=[]
  const device={
    getStorageSync:k=>cache.get(k),setStorageSync:(k,v)=>cache.set(k,v),removeStorageSync:k=>cache.delete(k),
    login:async()=>{calls.push('wx.login');return {code:'code-1'}},
    request({url,data,header,success}) {
      const ok=data=>success({statusCode:200,data})
      if (url.endsWith('/session')) {
        calls.push('session')
        assert.deepEqual(data,{code:'code-1'})
        return ok({token:'fresh'})
      }
      if(header.authorization==='Bearer expired')return success({statusCode:401,data:{}})
      assert.equal(header.authorization,'Bearer fresh')
      calls.push(data.op)
      if(data.op==='state'){
        assert.equal(data.diaryHome,false)
        return ok({me:{id:'new',name:'',needsProfile:true},rooms:[],kitchen:null})
      }
      assert.equal(data.invitation,invitation)
      if (data.op==='previewJoin')return ok({name:'老屋',joined:false,room:'k'})
      assert.equal(data.profile.nickname,'阿竹')
      return ok({me:{id:'new',name:'阿竹'},rooms:[{id:'k'}],kitchen:{id:'k',events:[]}})
    }
  }
  const app=await openApp(device,origin,{testOrigin:origin,envVersion:'trial'})
  await app.loadState({join:invitation})
  await app.joinFromLink('https://example.com/#/pages/home/index?join='+invitation+'&from=share')
  assert.deepEqual(calls,['wx.login','session','state','previewJoin'])
  assert.equal(app.s.kitchen,null)
  assert.equal(app.top.value.data.code,invitation)
  assert.equal(JSON.stringify([...cache]).includes(invitation),false)
  assert.equal(await app.doIt('join',{invitation:app.top.value.data.code,profile:{nickname:'阿竹'}}),true)
  assert.equal(app.me.value.name,'阿竹')
  assert.equal(calls.at(-1),'join')
})

test('跨环境或账号首次打开日记可创建小家，失效的明确邀请不回退',async()=>{
  const cache=new Map(),rows=new Map()
  let uid=id('u')
  const device={
    getStorageSync:key=>cache.get(key),
    setStorageSync:(key,value)=>cache.set(key,value),
    removeStorageSync:key=>cache.delete(key),
    async request({url,data,success}){
      if (url.endsWith('/session')) return success({statusCode:200,data:{token:'local'}})
      const db=documents(key=>rows.get(key))
      try {
        const result=await execute(db,uid,data)
        for (const [key,row] of db.changes) rows.set(key,row)
        success({statusCode:200,data:result})
      } catch(err) {success({statusCode:400,data:{error:err.message}})}
    }
  }
  const local=await openApp(device,'')
  await local.loadState()
  const oldRoom=local.k.value.id
  uid=id('u')
  const live=await openApp(device,'http://localhost:3212')
  await live.loadState()
  assert.equal(live.k.value.name,'我的小家')
  assert.notEqual(live.k.value.id,oldRoom)
  uid=id('u')
  const another=await openApp(device,'http://localhost:3212')
  await assert.rejects(another.loadState({room:oldRoom}),/请先加入/)
  await assert.rejects(another.loadState({room:oldRoom,meal:id('e')}))
  await another.loadState({join:'invalid'})
  assert.equal(another.s.kitchen,null)
  await another.loadState()
  assert.equal(another.k.value.name,'我的小家')
  uid=id('u')
  const fresh=await openApp(device,'http://localhost:3212')
  await fresh.loadState()
  assert.equal(fresh.k.value.name,'我的小家')
  assert.notEqual(fresh.k.value.id,another.k.value.id)
})

// 在内存中渲染真实组件，检查显示给用户的图片和调用微信预览时的地址。
function mount(t,component,props) {
  const node=()=>({children:[],addEventListener(){}})
  const root=node()
  const renderer=createRenderer({
    createElement:node,createText:node,createComment:node,setText(){},setElementText(){},
    parentNode:n=>n.parent,nextSibling:n=>n.parent.children[n.parent.children.indexOf(n)+1],
    patchProp(n,key,_,value){n[key]=value},
    insert(n,parent,anchor){n.parent=parent;parent.children.splice(anchor?parent.children.indexOf(anchor):parent.children.length,0,n)},
    remove(n){n.parent.children.splice(n.parent.children.indexOf(n),1)}
  })
  const app=renderer.createApp(component,props)
  app.component('scroll-view',{inheritAttrs:false,render(){return this.$slots.default?.()}})
  app.mount(root)
  t.after(()=>app.unmount())
  const nodes=n=>[n,...n.children.flatMap(nodes)]
  return name=>nodes(root).find(n=>n.class?.split(' ').includes(name))
}
const settle=()=>new Promise(resolve=>setImmediate(resolve))
test('初次点开请柬，登录失败可用原链接重试，查看摘要不创建厨房，提交后只显示等待确认',async t=>{
  const ticket={room:'k',meal:'e',pass:'one'},calls=[],cache=new Map()
  let tries=0
  const device={
    getWindowInfo:()=>({}),getMenuButtonBoundingClientRect:()=>({}),
    getStorageSync:k=>cache.get(k),setStorageSync:(k,v)=>cache.set(k,v),
    login:async()=>{if(!tries++)throw Error('cancel');return {code:'ok'}},
    request({url,data,success}){
      const ok=data=>success({statusCode:200,data})
      if(url.endsWith('/session'))return ok({token:'token'})
      calls.push(data)
      const card={title:'老友相聚',theme:'garden',host:'阿满',date:'2027-01-01',time:'19:00'}
      return ok({card,status:data.op==='requestSeat'?'pending':'new',profile:{needsProfile:true,avatar:0}})
    }
  }
  const app=await openApp(device,'https://example.com',{envVersion:'release',card:true})
  const el=mount(t,app.Card,{})
  device.onLoad(ticket)
  device.onShow()
  t.after(()=>device.onUnload())
  await settle()
  assert.equal(calls.length,0)
  await el('secondary').onTap()
  await settle()
  assert.deepEqual(calls,[{...ticket,op:'guestCard'}])
  el('wx-nickname').onBlur({detail:{value:'阿梅'}})
  await el('primary').onTap()
  await settle()
  assert.equal(calls[1].op,'requestSeat')
  assert.equal(calls[1].pass,'one')
  assert.equal(calls[1].profile.wxNickname,'阿梅')
  assert.ok(el('quiet'))
  assert.equal(el('wx-nickname'),undefined)
})

test('首次接受邀请直接带上昵称与头像，不额外保存资料或上传微信临时路径',async t=>{
  const calls=[], code='k'+'1'.repeat(18)+'.'+'2'.repeat(20)
  const device={
    getStorageSync:key=>key.startsWith('ss-session-')?'user-token':'',setStorageSync(){},removeStorageSync(){},
    request({data,success}){
      calls.push(data)
      success({statusCode:200,data:{me:{id:'u',name:'小满'},rooms:[{id:'k'}],kitchen:{id:'k',events:[]}}})
    },
    switchTab(){},showToast(){}
  }
  const app=await openApp(device,'https://example.com',{envVersion:'release',dialog:true,wxApi:{
    compressImage:async()=>({tempFilePath:'wxfile://small'}),
    getFileSystemManager:()=>({readFileSync:()=> 'image-bytes'})
  }})
  app.s.me={id:'u',name:'',needsProfile:true,avatar:0}
  app.open('join',{name:'老屋',code})
  const element=mount(t,app.QuickDialog,{})
  element('wx-nickname').onBlur({detail:{value:'小满'}})
  await element('wx-avatar').onChooseavatar({detail:{avatarUrl:'wxfile://face'}})
  await settle()
  // 原生选择器会触发页面隐藏，返回后弹层重新挂载，表单和邀请码都应保留。
  const resumed=mount(t,app.QuickDialog,{})
  assert.equal(resumed('wx-nickname').value,'小满')
  await resumed('primary').onTap()
  assert.equal(calls.length,1)
  assert.equal(calls[0].op,'join')
  assert.equal(calls[0].invitation,code)
  assert.equal(calls[0].profile.wxNickname,'小满')
  assert.equal(calls[0].profile.avatarData,'image-bytes')
  assert.doesNotMatch(JSON.stringify(calls),/wxfile:/)
})

async function albumPage(t) {
  let version=1,allowed=true
  const previews=[],requests=[]
  const meal={id:'m',stage:'done',rating:{},memories:[{id:'n',photo:'p',author:'u'}],published:true,
    attendees:{u:{id:'u',name:'小满',avatar:0}}}
  const diary=[{id:'j',date:'2025-01-01',time:'12:00',author:'u',rev:1}]
  const state={me:{id:'u'},kitchen:{id:'k',members:{u:{name:'我',role:'family'}},events:[],diary},rooms:[],meal}
  const device={
    getStorageSync(){},setStorageSync(){},showToast(){},previewImage:p=>previews.push(p),
    request({url,data,success}){
      const ok=data=>success({statusCode:200,data})
      if (url.endsWith('/session')) return ok({token:'test'})
      if (data.op==='state') return ok(structuredClone(state))
      requests.push(data.op)
      if (!allowed) return success({statusCode:400,data:{error:'未受邀'}})
      const link='/photos/test.jpg?until='+version
      if (data.op==='diaryPage') return ok({entries:{j:diary[0]},photos:{j:link}})
      if (data.op==='photos') return ok({photos:{p:link}})
    }
  }
  const app=await openApp(device,'',{album:true})
  await app.loadState()
  const book=mount(t,app.Book,{meals:diary}), photos=mount(t,app.Photos)
  await settle()
  return {app,book,photos,previews,requests,renew(){version++},revoke(){allowed=false}}
}

test('查看历史小聚时按当时昵称展示同桌人，家人管理权限按目前的角色判断',async t=>{
  const {app}=await albumPage(t)
  assert.equal(app.member('u').name,'小满')
  assert.equal(app.family.value,true)
  app.s.kitchen.members.u.role='friend'
  assert.equal(app.family.value,false)
})

test('下拉刷新会重取日记封面和小聚照片，即使版本和图片编号没有变化',async t=>{
  const {app,book,photos,renew}=await albumPage(t)
  assert.match(book('album-art').src,/until=1$/)
  assert.match(photos('memory-photo').src,/until=1$/)
  renew()
  await app.refresh()
  await settle()
  assert.match(book('album-art').src,/until=2$/)
  assert.match(photos('memory-photo').src,/until=2$/)
})

test('照片加载失败只重取一次，大图使用新地址，权限失效不再预览旧照片',async t=>{
  const {app,book,photos,renew,revoke,requests,previews}=await albumPage(t)
  renew()
  await app.refresh(false)
  await settle()
  assert.equal(requests.length,2)
  for (let i=0;i<2;i++) {
    book('album-art').onError()
    photos('memory-photo').onError()
    await settle()
  }
  assert.equal(requests.length,4)
  assert.match(book('album-art').src,/until=2$/)
  assert.match(photos('memory-photo').src,/until=2$/)
  renew()
  book('print-toggle').onTap()
  await settle()
  book('print-zoom').onTap()
  photos('memory-photo').onTap()
  await settle()
  assert.equal(previews.length,2)
  for (const {urls} of previews) assert.match(urls[0],/until=3$/)
  revoke()
  book('print-zoom').onTap()
  photos('memory-photo').onTap()
  await settle()
  assert.equal(previews.length,2)
  assert.equal(photos('memory-photo'),undefined)
  assert.equal(book('album-art'),undefined)
})
