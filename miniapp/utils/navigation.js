// 页面间只传资源标识和视图参数。具体内容按当前登录身份读取。
export const paths = {
  home: 'pages/home/index',
  gatherings: 'pages/dinner/index',
  kitchen: 'pages/kitchen/index',
  today: 'pages/kitchen/today',
  wishes: 'pages/wish/index',
  past: 'pages/memory/index',
  members: 'pages/kitchen/members',
  settings: 'pages/kitchen/settings',
  dinner: 'pages/dinner/detail',
  create: 'pages/dinner/create',
  invitation: 'pages/dinner/invitation',
  card: 'pages/dinner/card',
  shopping: 'pages/dinner/shopping',
  recipe: 'pages/recipe/detail',
  edit: 'pages/recipe/edit',
  search: 'pages/recipe/search',
  cooking: 'pages/recipe/cooking'
}
export const navItems = [
  {id:'home',label:'三餐',icon:'notebook'},
  {id:'gatherings',label:'小聚',icon:'table'},
  {id:'record',label:'标记一下'},
  {id:'kitchen',label:'菜谱',icon:'wok'},
  {id:'past',label:'我们',icon:'people'}
]
export const tabs = Object.fromEntries(navItems.filter(row=>row.icon).map(row=>[row.id,row.label]))

export function pageURL(name, params = {}) {
  const query = Object.entries(params)
    .filter(([,value]) => value !== undefined && value !== null && value !== '')
    .map(([key,value]) => key + '=' + encodeURIComponent(value)).join('&')
  return '/' + paths[name] + (query ? '?' + query : '')
}
function fail() {
  uni.showToast({ title:'暂时无法打开，请返回重试', icon:'none' })
}
export function switchTab(name) {
  uni.switchTab({ url:pageURL(name), fail })
}
export function go(name, params, replace = false) {
  const url = pageURL(name, params)
  if (replace) uni.redirectTo({ url, fail })
  else uni.navigateTo({ url, fail })
}
export function back(fallback = 'home') {
  if (getCurrentPages().length > 1) uni.navigateBack({ delta:1 })
  else switchTab(fallback)
}

// 点菜完成时跳过搜索、预览等中间页。分享直达时栈中可能没有小聚详情。
export function returnToDinner(room, meal) {
  const stack = getCurrentPages()
  const index = stack.map(page => page.route).lastIndexOf(paths.dinner)
  if (index >= 0 && index < stack.length - 1) {
    uni.navigateBack({ delta:stack.length - 1 - index })
  } else go('dinner', { room, meal }, true)
}

// 从选菜页打开的详情或手写草稿，保存后继续在原列表选菜。
export function finishOrdering(room,meal) {
  const stack=getCurrentPages()
  if(stack[stack.length-2]?.route===paths.search) uni.navigateBack({delta:1})
  else returnToDinner(room,meal)
}
