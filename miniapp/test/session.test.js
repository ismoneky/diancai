const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {build}=require('esbuild')
const {readFileSync}=require('node:fs')
const {parse,compileScript}=require('vue/compiler-sfc')
const {createRenderer}=require('vue')
const {documents}=require('../../shared/domain/service')
const {execute}=require('../../shared/domain/actions')
const {id}=require('../../shared/domain/model')

// 同一台设备换环境或登录账号。经过真实的前端入口与业务规则，替代微信存储和网络。
async function openApp(uni,origin,album=false) {
  const root=path.resolve(__dirname,'..')
  const components=album ? "export {default as Book} from './components/MemoryBook.vue';export {default as Photos} from './components/Memories.vue'" : ''
  const output=await build({
    absWorkingDir:root,stdin:{contents:"export * from './stores/index';"+components,resolveDir:root},
    bundle:true,platform:'node',write:false,
    external:['vue'],alias:{'@':root,'sishi-transport':path.join(root,'api/live.js')},
    plugins:[{name:'vue',setup(build){
      build.onLoad({filter:/\.vue$/},({path:filename})=>{
        const {descriptor}=parse(readFileSync(filename,'utf8'),{filename})
        return {contents:compileScript(descriptor,{id:filename,inlineTemplate:true,
          templateOptions:{compilerOptions:{isCustomElement:tag=>/^[a-z]/.test(tag)}}}).content}
      })
    }}],
    define:{'import.meta.env':JSON.stringify({VITE_API_ORIGIN:origin})}
  })
  const app={exports:{}}
  new Function('require','module','uni',output.outputFiles[0].text)(require,app,uni)
  return app.exports
}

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
  const node=()=>({children:[]})
  const root=node()
  const renderer=createRenderer({
    createElement:node,createText:node,createComment:node,setText(){},setElementText(){},
    parentNode:n=>n.parent,nextSibling:n=>n.parent.children[n.parent.children.indexOf(n)+1],
    patchProp(n,key,_,value){n[key]=value},
    insert(n,parent,anchor){n.parent=parent;parent.children.splice(anchor?parent.children.indexOf(anchor):parent.children.length,0,n)},
    remove(n){n.parent.children.splice(n.parent.children.indexOf(n),1)}
  })
  const app=renderer.createApp(component,props)
  app.mount(root)
  t.after(()=>app.unmount())
  const nodes=n=>[n,...n.children.flatMap(nodes)]
  return name=>nodes(root).find(n=>n.class?.split(' ').includes(name))
}
const settle=()=>new Promise(resolve=>setImmediate(resolve))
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
  const app=await openApp(device,'',true)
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
