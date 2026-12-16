const { check, text, id, canReadMemories, going } = require('./model')

const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0,10)
const canWriteMemory = (k, meal, uid) => going(k,meal).includes(uid) &&
  (meal.stage === 'done' || meal.date === today())

// 厨房保留轻量索引。正文和照片按页读取，文件路径只在存储层传递。
async function writeEntry(db,k,uid,p,newFile) {
  const list = k.diary || []
  let previous
  if (p.item) {
    const index = list.find(row => row.id === p.item)
    check(index && index.author === uid, '只能修改自己的记录')
    previous = await db.get(index.id)
    check(previous?.room === k.id && previous.author === uid)
    check(previous.rev === p.rev, '日记已更新，请刷新后重试')
  }
  if (p.op === 'deleteRecord') {
    check(previous)
    if (previous.file) db.removed.push(previous.file)
    db.save({id:previous.id,removed:true})
    k.diary = list.filter(row => row.id !== previous.id)
    return
  }

  const { date, time, place, dishes, companions, count } = p.data || {}
  check(typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0,10) === date && date <= today(), '请选择今天或过去的日期')
  check(typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time), '请选有效时间')
  const hasCount=count!=null && count!==''
  check(!hasCount || (['number','string'].includes(typeof count) && /^[1-9]\d{0,2}$/.test(count)), '人数请填 1 到 999 的整数')
  const body = text(p.text,300)
  const file = newFile || (p.removePhoto ? '' : previous?.file) || ''
  check(body || file, '写句话，或分享一张照片吧')
  const index = {id:previous?.id || id('j'),date,time,author:uid,rev:(previous?.rev || 0)+1}
  db.save({...index,room:k.id,text:body,file,count:hasCount?Number(count):null,place:text(place,50),dishes:text(dishes,160),
    companions:text(companions,100)})
  k.diary = [index,...list.filter(row => row.id !== index.id)]
  if (previous?.file && previous.file !== file) db.removed.push(previous.file)
}

async function readEntries(db,k,uid,ids) {
  check(Array.isArray(ids) && ids.length <= 12, '请分页读取日记')
  const entries = {}, assets = {}, photoIds = {}
  for (const key of new Set(ids)) {
    if (k.diary?.some(row => row.id === key)) {
      const row = await db.get(key)
      if (row?.room !== k.id) continue
      const {file,...entry} = row
      entries[key] = entry
      if (file) assets[key] = file
    } else if (k.events.some(row => row.id === key)) {
      const meal = await db.get(key)
      if (!canReadMemories(k,meal,uid)) continue
      const note = meal.memories.find(m => m.text)
      const cover = meal.memories.find(m => m.photo)
      entries[key] = {text:note?.text || '',author:note?.author || cover?.author || meal.host}
      const photo = cover?.photo
      if (photo) {
        entries[key].photoAuthor=cover.author
        const asset = await db.get(photo)
        if (asset?.meal === key && asset.file) {
          assets[key] = asset.file
          photoIds[key] = photo
        }
      }
    }
  }
  return {entries,assets,photoIds}
}

module.exports = {writeEntry,readEntries,canWriteMemory}
