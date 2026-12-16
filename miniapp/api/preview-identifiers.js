// 仅用于设备内的演示记录，不能作为登录或邀请凭证。
const hex = () => Math.floor(Math.random()*0x1000000).toString(16).padStart(6,'0')
export const id = prefix => prefix + hex() + hex() + hex()
export const token = () => ''
export function shoppingKey(row) {
  const str=JSON.stringify(row)
  let hash=0
  for (let i=0;i<str.length;i++) hash=(Math.imul(31,hash)+str.charCodeAt(i))>>>0
  return hash.toString(16)
}
