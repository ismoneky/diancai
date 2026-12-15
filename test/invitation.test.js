const {test}=require('node:test')
const assert=require('node:assert/strict')
const {cardPath, invitationCard, invitationText, readCard}=require('../utils/invitation')
const {createReminder}=require('../utils/reminder')

const meal={
  title:'周末 100% & %20 🍜', date:'2026-12-19', time:'18:30', theme:'hotpot', place:'小满家 · 东区 A+B',
  host:'user-1', kitchen:'private-room', id:'private-meal', invited:['friend-1'], answers:{'user-1':'yes'},
  message:'见面地点\n地址：住址详情\n地图坐标：23,120', dishes:[{name:'私房菜'}]
}

test('演示请柬独立打开，只带预览过的字段，特殊字符只解码一次',()=>{
  const card=invitationCard(meal,'小满')
  assert.deepEqual(card,{title:meal.title,place:meal.place,date:meal.date,time:meal.time,theme:meal.theme,host:'小满'})
  const path=cardPath({...card, message:meal.message, kitchen:meal.kitchen})
  assert.ok(path.startsWith('/pages/dinner/card?card='))
  const raw=path.split('card=')[1]
  assert.deepEqual(readCard(raw),card)
  assert.deepEqual(readCard(decodeURIComponent(raw)),card)
  for (const text of [decodeURIComponent(path), invitationText(card)]) {
    assert.doesNotMatch(text,/private-|user-|friend-|住址详情|坐标|私房菜/)
    assert.ok(text.includes(meal.place) && text.includes(meal.title))
  }
  const long={...card,host:'满'.repeat(15),title:'约'.repeat(30),place:'家'.repeat(50)}
  assert.ok(cardPath(long).length < 1024)
  assert.deepEqual(readCard(cardPath(long).split('card=')[1]),long)
})

test('残缺、超长、无效日期或陌生图片路径的请柬不加载',()=>{
  for (const raw of ['', undefined, ['a'], '%e0', '[]', '[1,2,3]', 'x'.repeat(2000)]) {
    assert.equal(readCard(raw),null)
  }
  const card=invitationCard(meal,'小满')
  for (const patch of [{title:'  '},{date:'2026-02-29'},{time:'26:00'},{theme:'../photo'},{place:'家'.repeat(51)}]){
    assert.equal(readCard(cardPath({...card,...patch}).split('card=')[1]),null)
  }
})

test('演示提醒按账号和厨房保存，选择和关闭后都不再反复询问',()=>{
  const data=new Map()
  const storage={read:key=>data.get(key),write:(key,value)=>data.set(key,value)}
  const state=createReminder(storage)
  state.offer('home')
  assert.equal(state.prompt,'')
  state.selectKitchen('u1','k1')
  state.offer('home')
  state.selectKitchen('u1','k1')
  assert.equal(state.prompt,'home')
  assert.equal(state.choose(true),true)
  state.offer('meal')
  assert.equal(state.prompt,'')
  state.selectKitchen('u2','k1')
  assert.equal(state.choice,'')
  state.selectKitchen('u1','k2')
  state.offer('meal')
  assert.equal(state.prompt,'meal')
  state.choose(false)
  const reopened=createReminder(storage)
  reopened.selectKitchen('u1','k2')
  reopened.offer('home')
  assert.equal(reopened.choice,'off')
  assert.equal(reopened.prompt,'')
  reopened.selectKitchen('u1','k1')
  assert.equal(reopened.choice,'on')
  reopened.choose(false)
  assert.equal(reopened.choice,'off')
})

test('无法保存时不误报提醒已勾选，不阻止正常进入厨房',()=>{
  const fail=()=>{throw new Error('空间不足')}
  const state=createReminder({read:fail,write:fail})
  state.selectKitchen('u','k')
  state.offer('meal')
  assert.equal(state.choose(true),false)
  assert.equal(state.choice,'')
  assert.equal(state.prompt,'meal')
})
