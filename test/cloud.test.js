const test = require('node:test')
const assert = require('node:assert/strict')
const { createHandler } = require('../cloudfunctions/sishi/cloud')

// A local contract check for the WeChat adapter. No cloud account, files or billable calls.
test('微信入口使用云端身份，隔离厨房，首次进入无样例数据',async()=>{
  let context={}
  const db=new Map()
  const cloud={
    DYNAMIC_CURRENT_ENV:'stub-environment',
    init(options){assert.equal(options.env,'stub-environment')},
    getWXContext:()=>context,
    database:()=>({
      runTransaction:async job=>{
        const pending=new Map()
        const result=await job({collection:name=>{
          assert.equal(name,'sishi')
          return {doc:key=>({
            get:async()=>({data:structuredClone(db.get(key)) || null}),
            set:async({data})=>pending.set(key,structuredClone(data))
          })}
        }})
        for (const [key,value] of pending) db.set(key,value)
        return result
      }
    })
  }
  const run=createHandler(cloud)
  assert.match((await run({op:'state',OPENID:'forged'})).error,/通过微信/)
  context={APPID:'app',OPENID:'first'}
  const first=await run({op:'state'})
  assert.equal(first.kitchen,null)
  assert.deepEqual(first.rooms,[])
  await run({op:'profile',data:{name:'春风'}})
  const home=(await run({op:'createKitchen',name:'小家'})).kitchen
  assert.equal(home.owner,first.me.id)
  context={APPID:'app',OPENID:'second'}
  const second=await run({op:'state',room:home.id,uid:first.me.id,OPENID:'first'})
  assert.notEqual(second.me.id,first.me.id)
  assert.equal(second.kitchen,null)
  await run({op:'profile',data:{name:'山月'}})
  const result=await run({op:'join',invitation:home.id+'.'+home.invite})
  assert.equal(result.kitchen.members[second.me.id].role,'friend')
  assert.equal(result.kitchen.invite,'')
  assert.match((await run({op:'rename',name:'更名',room:home.id,uid:first.me.id})).error,/权限/)
})
