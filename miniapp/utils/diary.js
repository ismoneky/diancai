import {agenda} from './meeting.js'

// 散席前就有人留念时，同一次小聚在首页只出现一次。
export function nextForDiary(events,uid,today) {
  return agenda(events.filter(m=>!m.memoryCount),uid,today,false).featured
}

// 同一场小聚的留言和照片只占一页，散席前主动留下的回忆也能立即翻到。
export function journalOf(events,diary=[],selected='') {
  const all=[...diary,...events.filter(m=>m.stage==='done' || m.memoryCount>0)]
  return {
    dates:new Set(all.map(m=>m.date)),
    meals:all.filter(m=>!selected || selected===m.date)
      .sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time))
  }
}
