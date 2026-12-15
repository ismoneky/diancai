const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { paths, tabs, pageURL, back, switchTab, returnToDinner } = require('../utils/navigation.js')
const bundleCloud = require('../scripts/bundle-cloud')
const project = path.resolve(__dirname, '..')

test('HBuilderX 工程入口、页面路由和原生底栏资源对应', () => {
  for (const file of ['App.vue','main.js','uni.scss','manifest.json','pages.json']) {
    assert.ok(fs.existsSync(path.join(project, file)), file)
  }
  assert.equal(require('../manifest.json').vueVersion, '3')
  const { pages, tabBar } = require('../pages.json')
  const routes = pages.map(item => item.path)
  assert.equal(routes[0], paths.home)
  assert.deepEqual(routes.sort(), Object.values(paths).sort())
  for (const route of routes) assert.ok(fs.existsSync(path.join(project, route + '.vue')), route)
  assert.deepEqual(tabBar.list.map(item => item.pagePath), Object.keys(tabs).map(name => paths[name]))
  for (const tab of tabBar.list) {
    for (const icon of [tab.iconPath, tab.selectedIconPath]) {
      const image = fs.readFileSync(path.join(project, icon))
      assert.equal(image.toString('ascii', 1, 4), 'PNG')
      assert.ok(image.length < 40 * 1024)
    }
  }
})

test('请柬与厨房邀请分开寻址，查询参数保留数字零并正确编码', () => {
  assert.equal(pageURL('home', { join:'k.123' }), '/pages/home/index?join=k.123')
  assert.equal(pageURL('invitation', { room:'k', meal:'e' }), '/pages/dinner/invitation?room=k&meal=e')
  assert.equal(pageURL('edit', { wish:undefined, meal:'a&b', online:0 }), '/pages/recipe/edit?meal=a%26b&online=0')
})

test('点菜后跳回小聚，独立打开请柬时替换当前页，单页返回落在对应标签', t => {
  let stack = [paths.home, paths.dinner, paths.search, paths.recipe]
  const calls = []
  global.getCurrentPages = () => stack.map(route => ({ route }))
  global.uni = {
    navigateBack: ({ delta }) => calls.push(['back', delta]),
    redirectTo: ({ url }) => calls.push(['replace', url]),
    switchTab: ({ url }) => calls.push(['tab', url])
  }
  t.after(() => { delete global.uni; delete global.getCurrentPages })
  returnToDinner('k', 'e')
  back()
  stack = [paths.invitation]
  returnToDinner('k', 'e')
  back('kitchen')
  switchTab('past')
  assert.deepEqual(calls, [
    ['back', 2], ['back', 1], ['replace', '/pages/dinner/detail?room=k&meal=e'],
    ['tab', '/pages/kitchen/index'], ['tab', '/pages/memory/index']
  ])
})

test('微信构建区分本地与云环境，复制云函数时排除本机依赖', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sishi-build-'))
  t.after(() => fs.rmSync(dir, { recursive:true, force:true }))
  const file = path.join(dir, 'project.config.json')
  fs.writeFileSync(file, JSON.stringify({ appid:'touristappid', setting:{ urlCheck:false } }))
  bundleCloud(project, dir, {})
  assert.equal(JSON.parse(fs.readFileSync(file)).appid, 'touristappid')
  bundleCloud(project, dir, { WX_APPID:'wx-example', VITE_CLOUD_ENV:'cloud-example' })
  const config = JSON.parse(fs.readFileSync(file))
  assert.equal(config.appid, 'wx-example')
  assert.equal(config.setting.urlCheck, true)
  assert.equal(config.cloudfunctionRoot, 'cloudfunctions/')
  const fn = path.join(dir, config.cloudfunctionRoot, 'sishi')
  assert.ok(fs.existsSync(path.join(fn,'index.js')))
  assert.equal(fs.existsSync(path.join(fn,'node_modules')), false)
})

test('自建微信工程开启域名校验，不复制云函数，拒绝混用云环境或明文公网域名', t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sishi-hosted-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const file=path.join(dir,'project.config.json')
  fs.writeFileSync(file, JSON.stringify({appid:'touristappid',setting:{urlCheck:false},cloudfunctionRoot:'cloudfunctions/'}))
  const env={WX_APPID:'wx-example',VITE_API_ORIGIN:'https://food.example.com'}
  bundleCloud(project,dir,env)
  const result=JSON.parse(fs.readFileSync(file))
  assert.equal(result.appid,env.WX_APPID)
  assert.equal(result.setting.urlCheck,true)
  assert.equal(result.cloudfunctionRoot,undefined)
  assert.equal(fs.existsSync(path.join(dir,'cloudfunctions')),false)
  assert.throws(()=>bundleCloud(project,dir,{...env,VITE_CLOUD_ENV:'cloud'}),/其中一种/)
  assert.throws(()=>bundleCloud(project,dir,{VITE_API_ORIGIN:'http://food.example.com'}),/HTTPS/)
})
