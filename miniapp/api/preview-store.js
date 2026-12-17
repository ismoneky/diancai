const {execute}=require('../../server/src/domain/actions')
const {id,check}=require('../../server/src/domain/model')
const {starter}=require('../../server/src/domain/starter')
const seed=require('../../server/src/domain/demo')

// 只补全单机示例的原始地点，保留已经改过的请柬和点菜记录。
const samplePlaces = {
  '等你回家吃饭':['下班回来喝碗汤','小满家 · 梧桐里','春风路 16 号，梧桐里南门','进门就能看到那棵梧桐树。'],
  '周末围炉小聚':['周六一起涮火锅','阿屿家 · 云栖花园','桂花路 28 号，云栖花园东门','到东门给我发消息，我来接你。'],
  '小禾的生日晚餐':['给小禾过生日','桂花小馆 · 湖滨店','湖滨路 7 号，桂花小馆二楼','订了靠窗那桌，报小禾的名字就好。']
}
function updateExamples(rows,uid) {
  const home=rows[rows[uid]?.rooms?.[0]]
  if(!home || home.samplePlacesUpdated || home.owner!==uid || home.name!=='梧桐小院') return false
  for(const entry of home.events){
    const meal=rows[entry.id]
    const sample=samplePlaces[entry.title]
    if(!Array.isArray(sample)||!meal||meal.rev!==1||entry.place!==home.name) continue
    const [title,place,address,arrival]=sample
    // 示例的三种身份分别是发起人、待回应和已赴约。
    if(meal.theme==='birthday' && meal.host===uid){
      const members=Object.values(home.members)
      const friend=members.find(m=>m.name==='梨子' && !meal.answers[m.id])
      const guest=members.find(m=>m.name==='大川' && meal.answers[m.id]==='yes')
      if(friend && guest){
        meal.host=entry.host=friend.id
        delete meal.answers[guest.id]
        meal.answers[friend.id]='yes'
        entry.answers={...meal.answers}
        entry.people=entry.people.map(id=>id===guest.id?friend.id:id)
        for(const dish of entry.menu) if(dish.author===guest.id)dish.author=friend.id
        for(const dish of meal.dishes){
          if(dish.author===guest.id)dish.author=friend.id
          dish.fans=dish.fans.map(id=>id===guest.id?friend.id:id)
        }
      }
    }
    entry.title=meal.title=title
    entry.place=meal.place=place
    meal.message+='\n\n【见面地点】\n地址：'+address+'\n碰面：'+arrival
  }
  home.samplePlacesUpdated=true
  return true
}

// 独立的设备数据。每条命令从已提交的快照开始，校验失败不会留下半条记录。
function createPreview(storage,{demo=false}={}) {
  const uid='u000000000000000001'
  const recipes=starter()
  const settings={
    allowCreate:true, online:false, avatars:[0,1,2,3,4,5,6,7,8],
    themes:['home','garden','hotpot','birthday','moon'],recipes,
    categories:[...new Set(recipes.map(r=>r.category))]
  }
  let queue=Promise.resolve()
  async function apply(payload) {
    const input=JSON.parse(JSON.stringify(payload))
    check(!['join','previewJoin','rotate'].includes(input.op),'单机体验暂不能邀请或加入其他人的厨房')
    check(!['search','lookup'].includes(input.op),'单机体验请从厨房选菜，或手写菜谱')
    const rows=JSON.parse(storage.read() || '{}')
    // 单机数据按设备隔离，旧用户继续读原来的厨房。
    if (input.op==='state') {
      delete input.invitation
      input.diaryHome=true
    }
    let dirty=updateExamples(rows,uid)
    const db={
      seed(db,user) {
        if (!demo) return
        seed(db,user)
        db.save(user)
        updateExamples(rows,uid)
      },
      config:settings,removed:[],
      get(key) { return rows[key] },
      save(row) { rows[row.id]=row;dirty=true }
    }
    let savedFile
    try {
      if (['remember','record'].includes(input.op) && input.image) {
        await execute(db,uid,{op:input.op==='record'?'access':'authorizePhoto',room:input.room,meal:input.meal})
        savedFile=await storage.storePhoto(input.image)
        if (input.op==='remember') {
          input.photo=id('p')
          db.save({id:input.photo,uid,meal:input.meal,file:savedFile})
        }
      }
      const result=await execute(db,uid,input,false,savedFile)
      if (dirty) storage.write(JSON.stringify(rows))
      for (const file of db.removed) storage.deletePhoto(file)
      if (input.op==='photos') return {photos:result.assets}
      if (input.op==='diaryPage') return {entries:result.entries,photos:result.assets}
      return result
    } catch (err) {
      if (savedFile) storage.deletePhoto(savedFile)
      throw err
    }
  }
  return payload=>{
    const job=queue.then(()=>apply(payload))
    queue=job.catch(()=>{})
    return job
  }
}

module.exports={createPreview}
