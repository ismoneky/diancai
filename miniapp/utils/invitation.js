import { pageURL } from './navigation.js'

// 支持原始邀请码、小程序路径和分享链接，只取 join 参数，不把整个网址传到服务端。
export function kitchenCode(value) {
  let raw=String(value || '').trim()
  try {
    if (!raw.includes('?')) raw=decodeURIComponent(raw)
    const match=raw.match(/(?:^|[?&])join=([^&#\s]+)/)
    if (match) raw=decodeURIComponent(match[1])
  } catch { return '' }
  return /^k[0-9a-f]{18}\.[0-9a-f]{20}$/.test(raw) ? raw : ''
}

// 发起人分享单场请柬。其余人的分享仍只允许已有权限的人打开。
export function mealInvitePath(meal,uid) {
  const target={room:meal.kitchen,meal:meal.id}
  if (meal.host===uid && meal.stage!=='done' && meal.guestPass) {
    return pageURL('card',{...target,pass:meal.guestPass})
  }
  return pageURL('invitation',target)
}

// 单机版的编号只在发起人的设备上有效。分享时只传预览中的字段，
// 不传原始 meal，尤其不能把含精确地址、坐标的 message 带出去。
export function invitationCard(meal, host) {
  const { title, place, date, time, theme } = meal
  return { title, place, date, time, theme, host }
}

export function cardPath(card) {
  const { title, place, date, time, theme, host } = card
  const data = JSON.stringify([title, place, date, time, theme, host])
  return pageURL('card', { card:data })
}

export function readCard(raw) {
  if (typeof raw !== 'string' || !raw || raw.length > 1200) return null
  try {
    // H5 路由可能已经解码，保留标题和地点里原有的百分号。
    const fields = JSON.parse(raw.startsWith('[') ? raw : decodeURIComponent(raw))
    if (!Array.isArray(fields) || fields.length !== 6 ||
      !fields.every(v => typeof v === 'string' && v.trim())) return null
    const [title, place, date, time, theme, host] = fields
    if (title.length > 30 || place.length > 50 || host.length > 15 ||
      !['home','garden','hotpot','birthday','moon'].includes(theme) ||
      !/^\d{4}-\d\d-\d\d$/.test(date) || new Date(date).toISOString().slice(0,10) !== date ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null
    return { title, place, date, time, theme, host }
  } catch { return null }
}

export function invitationText({ host, title, date, time, place }) {
  return [host+' 邀你一起吃饭', title, date+' '+time, place, '四时有味，三餐有约。'].join('\n')
}
