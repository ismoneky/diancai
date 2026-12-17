import { reactive } from 'vue'
import { onLoad, onShow, onHide, onUnload, onPullDownRefresh } from '@dcloudio/uni-app'
import { tabs, go } from '@/utils/navigation'
import { previewMode, s, top, close, loadState, leaveDinner, refresh, joinFromLink, toast } from '@/stores'
import { nowDate } from '@/utils/display'

const dinnerPages = ['dinner', 'shopping', 'invitation', 'search']

// 生命周期注册在页面上。每个页面保留自己的查询条件和表单，返回时只更新共享数据。
export function usePage(name, init) {
  const tab = Object.prototype.hasOwnProperty.call(tabs, name)
  const page = reactive({ name, tab, today:nowDate(), query:{}, active:false, loading:true, error:'' })
  let initialized = false
  let timer

  onLoad(options => { page.query = options || {} })

  async function load(force = false) {
    page.error = ''
    const query = page.query
    const { room, meal, join } = query
    // 兼容旧版从首页进入的请柬，只跳转一次。
    if (name === 'home' && meal && !join) {
      page.query = {}
      go('invitation', { room, meal })
      return
    }
    try {
      if (dinnerPages.includes(name) && !meal) throw new Error('请从小聚列表重新进入')
      if (tab) leaveDinner()
      // 离开来宾详情时直接加载自己的厨房，避免短暂挂载新手欢迎页。
      const missing = !s.me || (tab && s.kitchen?.guest) || (room && room !== s.kitchen?.id) || (meal && meal !== s.meal?.id)
      // 发生版本冲突后，即使从未刷新的请柬返回编辑，也要读到最新名单。
      const openEditor=name==='create' && meal && !initialized && !s.offline
      if (force || missing || openEditor || join) {
        page.loading = true
        if (!await loadState({...query,diaryHome:name==='home'}, force)) return
      } else if ((tab || name === 'dinner' || name === 'shopping') && !s.offline) {
        refresh(false)
      }
      if (!page.active) return
      if (!initialized && init && s.kitchen) await init(query)
      initialized = true
      if (name === 'home' && join) {
        try { await joinFromLink(join) } catch (err) {
          if (err.offline || err.status===401) throw err
          toast(err.message || '请检查邀请链接')
        }
      }
      if (tab) page.query = {}
    } catch (err) {
      page.error = err.message || '连接失败，请检查网络或云开发环境'
    } finally {
      page.loading = false
    }
  }
  function hide() {
    page.active = false
    clearInterval(timer)
  }
  onShow(() => {
    // H5 通过样式隐藏原生底栏，返回时路由尚未切换，调用 hideTabBar 会失败。
    // #ifndef H5
    if (tab) uni.hideTabBar({animation:false})
    // #endif
    page.today=nowDate()
    page.active = true
    load()
    clearInterval(timer)
    if (!previewMode && (name === 'dinner' || name === 'shopping' || name === 'invitation')) {
      timer = setInterval(() => {
        if (!page.loading && !page.error && !s.offline) refresh(false)
      }, name==='invitation'?15000:45000)
    }
  })
  onHide(hide)
  onUnload(() => {
    hide()
    close()
  })
  onPullDownRefresh(async () => {
    try {
      if (page.error || s.offline) await load(true)
      else if (!page.loading) await refresh()
    } finally { uni.stopPullDownRefresh() }
  })

  return { page, reload:() => load(true), top }
}
