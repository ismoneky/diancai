const { id, kitchen, addMember, newMeal, newDish, indexMeal } = require('../cloudfunctions/sishi/model')

function seed(db, me) {
  Object.assign(me,{ name:'小满', avatar:0, taste:'爱吃酸甜味', avoid:'' })
  const home = kitchen(me,'梧桐小院',true)
  const members = [me]
  for (const [i,name] of ['阿屿','小禾','大川','梨子','小林'].entries()) {
    const person = { id:id('u'), name, rooms:[], taste:'', avoid:['','不吃香菜','','少辣',''][i], avatar:i+1 }
    addMember(home,person,i === 0 ? 'family' : 'friend')
    db.save(person)
    members.push(person)
  }
  const when = delta => new Date(Date.now() + 8*3600000 + delta*86400000).toISOString().slice(0,10)
  function plan(delta, title, time, theme, scope, count, dishes, message, host = 0) {
    const e = newMeal(home,members[host].id,{ title,date:when(delta),time,theme,scope,place:'梧桐小院',message })
    for (let i=0;i<count;i++) e.answers[members[i].id] = 'yes'
    if (host !== 0 && delta >= 0) delete e.answers[me.id]
    dishes.forEach((i,j) => {
      const author = members[host !== 0 && delta >= 0 ? 1+j%(count-1) : j%count].id
      const d = newDish(home.recipes[i],author,{ from:home.name,origin:home.id,cook:j < 2 || delta < 0 ? author : '' })
      if (j === 0) d.fans.push(members[author===members[1].id?2:1].id)
      e.dishes.push(d)
    })
    if (delta < 0) {
      e.stage = 'done'
      e.memories.push({ id:id('n'), author:members[1].id, photo:'', text:'第一次一起下厨，最后一块红烧肉留给了洗碗的人。', at:Date.now()+delta*86400000 })
      e.rating[me.id] = 5
    }
    indexMeal(home,e)
    db.save(e)
  }
  plan(0,'等你回家吃饭','19:00','home','family',2,[0,1,2,4],'下班慢慢走，汤还在小火煨着。')
  const saturday = (6 - new Date(when(0)).getUTCDay() + 7) % 7 || 7
  plan(saturday,'周末围炉小聚','18:30','hotpot','friends',5,[6,3,5,9,7,8],'好久没聚了，带上想吃的菜，来家里热闹一下。',1)
  plan(saturday+5,'小禾的生日晚餐','18:00','birthday','friends',4,[3,9,0,7,8],'这次的蛋糕一起做吧。')
  plan(-3,'月下团圆饭','18:30','moon','friends',5,[0,3,5,9,10],'院子里的灯亮了，等你们来。')
  plan(-12,'两个人的家常菜','19:00','home','family',2,[0,2,4],'今晚有你最爱吃的菜。')
  for (const [i,name] of ['糖醋排骨','可乐鸡翅','桂花糯米藕'].entries()) {
    home.wishes.push({ id:id('w'), name, author:members[i+1].id, note:['想吃偏酸一点的','多留点汤汁拌饭','上次在杭州尝过，一直念着'][i],
      fans: members.slice(1,5-i).map(m=>m.id), at:Date.now()-i*86400000 })
  }
  db.save(home)
}
module.exports = seed
