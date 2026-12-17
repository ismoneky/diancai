const { check } = require('./model')

const get = (list, key) => {
  const target = list.find(r => r.id === key)
  check(target, '内容已变更，请刷新')
  return target
}
function toggle(array, value) {
  const at = array.indexOf(value)
  if (at < 0) array.push(value)
  else array.splice(at,1)
}

module.exports = { get, toggle }
