// 仅记录各厨房的本机演示选择，不代表微信授权或可用的订阅次数。
export function createReminder(storage) {
  return {
    key:'', choice:'', prompt:'',
    selectKitchen(user, room) {
      const key = user && room ? 'ss-demo-reminder:'+user+':'+room : ''
      if (this.key === key) return
      this.key = key
      this.prompt = this.choice = ''
      if (!key) return
      try {
        const value = storage.read(key)
        if (value === 'on' || value === 'off') this.choice = value
      } catch { /* 读取演示选项失败不影响打开厨房。 */ }
    },
    offer(target) {
      if (this.key && !this.choice) this.prompt = target
    },
    choose(enabled) {
      if (!this.key) return false
      const value = enabled ? 'on' : 'off'
      try { storage.write(this.key, value) }
      catch { return false }
      this.choice = value
      this.prompt = ''
      return true
    }
  }
}
