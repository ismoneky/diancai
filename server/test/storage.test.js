const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {spawn,spawnSync} = require('node:child_process')
const {once} = require('node:events')

// 使用真实入口和临时 SQLite 库，模拟 Linux 的挂载表和微信登录。
function sandbox(t) {
  const cwd=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'sishi-storage-')))
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}))
  const dir=path.join(cwd,'data')
  const file=name=>path.join(dir,name)
  const env={NODE_ENV:'production',WX_APPID:'wx-storage-test',WX_APP_SECRET:'mock',
    PORT:'0',DATA_DIR:dir,APP_ENV:'test'}
  const preload=path.join(cwd,'mount.cjs')
  fs.writeFileSync(preload,`
    const fs=require('node:fs'), read=fs.readFileSync
    fs.readFileSync=(p,...args)=>p==='/proc/self/mountinfo'?process.env.MOUNTS:read(p,...args)
    globalThis.fetch=async()=>({ok:true,json:async()=>({openid:'test-user'})})
  `)
  const mount=(type='ext4',point=dir,opts='rw')=>'41 32 8:1 /var/lib/sishi-test '+point+' '+opts+',relatime - '+type+' /dev/vda1 rw'
  const run=(overrides={},entry='main',args=['--production'])=>{
    const result=spawnSync(process.execPath,['--require',preload,path.resolve(__dirname,'../dist/'+entry+'.js'),...args],
      {cwd,env:{...env,MOUNTS:mount(),...overrides},encoding:'utf8',timeout:8000})
    assert.ifError(result.error)
    return result
  }
  async function start() {
    const proc=spawn(process.execPath,['--require',preload,path.resolve(__dirname,'../dist/main.js'),'--production'],
      {cwd,env:{...env,MOUNTS:mount()},timeout:15000})
    const exited=once(proc,'exit')
    const close=async()=>{if (proc.exitCode===null) proc.kill('SIGTERM');await exited}
    t.after(close)
    const output=await Promise.race([once(proc.stdout,'data').then(([b])=>b.toString()),exited.then(()=> '')])
    const origin=output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
    assert.ok(origin,'服务应启动并监听本机端口')
    const post=async(url,data,token)=>fetch(origin+'/api/'+url,{method:'POST',headers:{
      'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(data)})
    const {token}=await (await post('session',{code:'local-code'})).json()
    assert.ok(token)
    return {close,health:async()=>(await fetch(origin+'/healthz')).status,api:data=>post('sishi',data,token)}
  }
  return {dir,file,run,mount,start}
}

test('重启能读到原厨房，运行中换走数据库或篡改环境标记会拒绝写入并返回 503',async t=>{
  const {dir,file,run,start}=sandbox(t)
  fs.mkdirSync(dir)
  const probe='.sishi-probe.Abc012345678'
  fs.writeFileSync(file(probe),'sishi-test')
  const init=run({},'prepare',['sishi-test','init',probe])
  assert.equal(init.status,0,init.stderr)
  const first=await start()
  const add={op:'createKitchen',name:'梧桐院',profile:{nickname:'小满'}}
  const {kitchen}=await (await first.api(add)).json()
  assert.ok(kitchen.id)
  await first.close()
  const after=await start()
  assert.equal(await after.health(),200)
  const state=await (await after.api({op:'state'})).json()
  assert.equal(state.kitchen.id,kitchen.id)
  fs.writeFileSync(file('.sishi-environment'),'sishi')
  assert.equal(await after.health(),503)
  assert.equal((await after.api(add)).status,503)
  fs.writeFileSync(file('.sishi-environment'),'sishi-test')
  const db=file('sishi.db')
  fs.renameSync(db,file('old.db'))
  fs.copyFileSync(file('old.db'),db)
  assert.equal(await after.health(),503)
  assert.equal((await after.api(add)).status,503)
  await after.close()
})

test('只有发布主机的探针可见时才能首次建库，重复初始化和丢库后的更新均不覆盖数据',t=>{
  const {dir,file,run}=sandbox(t)
  fs.mkdirSync(dir)
  const probe='.sishi-probe.Xyz987abcd12'
  const prepare=(action,options={})=>run(options,'prepare',['sishi-test',action,probe])
  const db=file('sishi.db'), marker=file('.sishi-environment')
  assert.match(prepare('init').stderr,/宿主机/)
  assert.equal(fs.existsSync(db),false)
  fs.writeFileSync(file(probe),'sishi-test')
  assert.match(prepare('init',{APP_ENV:'production'}).stderr,/APP_ENV/)
  assert.match(prepare('deploy').stderr,/标记/)
  assert.equal(fs.existsSync(marker),false)
  const init=prepare('init')
  assert.equal(init.status,0,init.stderr)
  assert.equal(fs.readFileSync(marker,'utf8').trim(),'sishi-test')
  const before=fs.readFileSync(db)
  assert.match(prepare('init').stderr,/空目录/)
  assert.deepEqual(fs.readFileSync(db),before)
  const update=prepare('deploy')
  assert.equal(update.status,0,update.stderr)
  const snapshots=fs.readdirSync(file('backups'))
  assert.equal(snapshots.length,1)
  const restored=file('backups/'+snapshots[0])
  assert.equal(fs.readFileSync(path.join(restored,'.sishi-environment'),'utf8'),'sishi-test')
  const wrongBackup=run({APP_ENV:'production'},'backup',[])
  assert.equal(wrongBackup.status,1)
  assert.match(wrongBackup.stderr,/另一个环境/)
  assert.equal(fs.readdirSync(file('backups')).length,1)
  fs.writeFileSync(marker,'sishi')
  assert.match(run({APP_ENV:'production'}).stderr,/数据库属于另一个环境/)
  fs.writeFileSync(marker,'sishi-test')
  fs.renameSync(db,file('original.db'))
  assert.match(prepare('deploy').stderr,/数据库/)
  assert.match(prepare('init').stderr,/空目录/)
  assert.equal(fs.existsSync(db),false)
})

test('普通启动不认领空目录、已丢库的旧目录或其他环境，空数据库不能被自动补成新库',t=>{
  const {dir,file,run}=sandbox(t)
  fs.mkdirSync(dir)
  const db=file('sishi.db')
  const marker=file('.sishi-environment')
  for (const [label,reason] of [[null,/标记/],['sishi',/另一个环境/],['sishi-test',/数据库/]]) {
    if (label) fs.writeFileSync(marker,label)
    const result=run()
    assert.equal(result.status,1,result.stderr)
    assert.match(result.stderr,reason)
    assert.equal(fs.existsSync(db),false)
  }
  fs.writeFileSync(db,'')
  assert.match(run().stderr,/数据库/)
  assert.equal(fs.statSync(db).size,0)
  const {DatabaseSync}=require('node:sqlite')
  const other=new DatabaseSync(db)
  other.exec('CREATE TABLE docs(id TEXT PRIMARY KEY,value TEXT)')
  other.close()
  const before=fs.readFileSync(db)
  assert.match(run().stderr,/数据库/)
  assert.deepEqual(fs.readFileSync(db),before)
})

test('容器漏挂、挂在上级目录、使用临时文件系统或未指定环境时，在创建库之前停止',t=>{
  const {dir,file,run,mount}=sandbox(t)
  const local=run({NODE_ENV:'development'},'main',['--local'])
  assert.match(local.stderr,/容器不能使用本机预览/)
  assert.equal(fs.existsSync(dir),false)
  for(const [options,reason] of [
    [{MOUNTS:''},/挂载/],
    [{MOUNTS:mount('ext4',path.dirname(dir))},/挂载/],
    [{MOUNTS:mount('tmpfs')},/挂载/],
    [{MOUNTS:mount('overlay')},/挂载/],
    [{MOUNTS:mount('ext4',dir,'ro')},/挂载/],
    [{MOUNTS:mount()+'\n'+mount('tmpfs',file('photos'))},/挂载/],
    [{APP_ENV:'',SISHI_BIND:'0.0.0.0'},/APP_ENV/],
    [{APP_ENV:undefined,SISHI_BIND:'0.0.0.0'},/APP_ENV/],
    [{DATA_DIR:undefined},/DATA_DIR/],
    [{APP_ENV:'typo'},/APP_ENV/],
    [{DATA_DIR:'data'},/DATA_DIR/]
  ]) {
    const result=run(options)
    assert.equal(result.status,1,result.stderr)
    assert.match(result.stderr,reason)
    assert.equal(fs.existsSync(dir),false)
  }
})
