import { reactive, watch } from 'vue'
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
      const missing = !s.me || (room && room !== s.kitchen?.id) || (meal && meal !== s.meal?.id)
      if (force || missing) {
        page.loading = true
        if (!await loadState(query, force)) return
      } else if ((tab || name === 'dinner' || name === 'shopping') && !s.offline) {
        refresh()
      }
      if (!page.active) return
      if (!initialized && init && s.kitchen) await init(query)
      initialized = true
      if (tab) page.query = {}
      if (name === 'home' && join) {
        try { await joinFromLink(join) } catch (err) { toast(err.message || '请检查邀请链接') }
      }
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
    page.today=nowDate()
    page.active = true
    load()
    clearInterval(timer)
    if (!previewMode && (name === 'dinner' || name === 'shopping')) {
      timer = setInterval(() => {
        if (!page.loading && !page.error && !s.offline) refresh()
      }, 45000)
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

  // 微信的原生底栏在普通视图之上，弹窗打开时收起，避免遮挡按钮。
  if (tab) {
    watch(() => page.active ? !!top.value || (!!s.me && !s.kitchen) : undefined, hidden => {
      if (hidden === undefined) return
      if (hidden) uni.hideTabBar({ animation:false })
      else uni.showTabBar({ animation:false })
    }, { flush:'post' })
  }
  return { page, reload:() => load(true), top }
}
