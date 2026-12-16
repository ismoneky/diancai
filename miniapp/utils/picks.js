// 先排主菜，再补汤羹、主食等。匹配不到时从其余可选菜品里补足。
export function suggestMenu(recipes,{people,balance,minutes,recent,keep=[],previous=[]},random=Math.random){
  const size=Math.min(people+1,8)
  const choices=recipes.filter(r=>!minutes || r.minutes && r.minutes<=minutes)
  const kept=keep.filter(r=>choices.some(t=>t.id===r.id)).slice(0,size)
  const slots=['荤菜','素菜','汤羹','荤菜','主食','素菜','荤菜','甜品'].slice(0,size)
  if(balance==='偏素') {
    slots[0]='素菜'
    if(size>=4)slots[3]='素菜'
  }
  if(balance==='偏荤'){
    slots[1]='荤菜'
    if(size>=6)slots[5]='荤菜'
  }
  for(const r of kept){
    const at=slots.indexOf(r.category)
    slots.splice(at<0?slots.length-1:at,1)
  }
  const pool=choices.filter(r=>!kept.some(t=>t.id===r.id))
  for (const slot of slots){
    if(!pool.length)break
    const ranked=pool.map(r=>({r,score:random()+(slot===r.category?3:0)-(recent.has(r.name)?1:0)-(previous.includes(r.id)?1.4:0)}))
    const winner=ranked.sort((a,b)=>b.score-a.score)[0].r
    kept.push(winner)
    pool.splice(pool.indexOf(winner),1)
  }
  return kept
}

export function swapDish(recipes,current,index,minutes,recent,random=Math.random){
  const pool=recipes.filter(r=>(!minutes||r.minutes&&r.minutes<=minutes)&&!current.some(t=>t.id===r.id))
  const category=current[index].category
  return pool.map(r=>({r,score:random()+(category===r.category?2:0)-(recent.has(r.name)?1:0)}))
    .sort((a,b)=>b.score-a.score)[0]?.r
}
