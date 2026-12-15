const { createHash } = require('node:crypto')
const { going } = require('./model')

function parse(line) {
  const raw = line.trim().replace(/^[-* ]+/, '').replace(/\s*=\s*/, ' ')
  if (!raw || /^(每份|可选配料|必须配料|必选|每人|注意|工具|可选原料)|[：:]$/.test(raw)) return
  const match = raw.match(/^(.+?)\s*(\d+(?:\.\d+)?)\s*(克|千克|g|kg|ml|毫升|斤|个|条|块|支|片|碗|根|勺|瓶|只|两|份|把|盒|瓣|颗|枚|包|杯|张|升|棵|罐|粒|袋|L)(?:[（(].*)?$/i)
  if (!match || /[~～至–—-]\s*$/.test(match[1])) return { name: raw, amount: 0, unit: '' }
  const unit = match[3].toLowerCase()
  return { name: match[1].trim(), amount: Number(match[2]), unit: ({ 克:'g', 千克:'kg', 毫升:'ml' })[unit] || unit }
}

// Aggregate only unambiguous quantities with matching units. Keep ingredients brought by different cooks separate.
function shopping(k,e) {
  const groups = new Map()
  const people = going(k,e)
  function append(line, owner, dish, extra) {
    const part = parse(line)
    if (!part) return
    const key = JSON.stringify([part.name,part.unit,owner,extra])
    if (!groups.has(key)) groups.set(key,{ ...part, amount:0, owner, extra, dishes:[] })
    const item = groups.get(key)
    item.amount += part.amount
    if (dish && !item.dishes.includes(dish)) item.dishes.push(dish)
  }
  for (const d of e.dishes) {
    if (!d.selected) continue
    const owner = d.bring && people.includes(d.cook) ? d.cook : e.host
    for (const line of d.ingredients.split('\n')) append(line,owner,d.name,'')
  }
  for (const item of e.extra) append(item.text, e.host,'',item.id)
  return [...groups.values()].map(row => {
    const key = createHash('sha256').update(JSON.stringify(row)).digest('hex').slice(0,18)
    const action = e.shopping[key]
    return { ...row, key, amount: +row.amount.toFixed(3),
      owner: people.includes(action?.owner) ? action.owner : row.owner, done: !!action?.done }
  })
}
module.exports = { parse, shopping }
