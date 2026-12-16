const { test } = require('node:test')
const assert = require('node:assert/strict')
const { journalOf, nextForDiary } = require('../utils/diary')
const { navItems, tabs } = require('../utils/navigation')

const day = (offset=0) => new Date(Date.now()+28800000+offset*86400000).toISOString().slice(0,10)

test('底栏中间的加号只打开面板，日记按时间合并独立记录、当天回忆和历史小聚',()=>{
  assert.deepEqual(navItems.map(i=>i.label),['三餐','小聚','标记一下','菜谱','我们'])
  assert.equal('record' in tabs,false)
  const events=[
    {id:'old',stage:'done',date:day(-1),time:'19:00'},
    {id:'open',stage:'open',date:day(),time:'19:00',memoryCount:2},
    {id:'invite',stage:'fixed',date:day(1),time:'12:00'}
  ]
  const personal=[{id:'early',date:day(),time:'10:00'},{id:'late',date:day(),time:'21:00'}]
  const all=journalOf(events,personal)
  assert.deepEqual(all.meals.map(m=>m.id),['late','open','early','old'])
  assert.deepEqual([...all.dates],[day(),day(-1)])
  assert.deepEqual(journalOf(events,personal,day(-1)).meals.map(m=>m.id),['old'])
  assert.deepEqual(journalOf(events).meals.map(m=>m.id),['open','old'])
  const going=events.map(m=>({...m,answers:{me:'yes'}}))
  assert.equal(nextForDiary(going,'me',day()).id,'invite')
  assert.equal(nextForDiary(going.slice(0,2),'me',day()),null)
})
