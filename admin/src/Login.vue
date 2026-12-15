<script setup>
import {ref,onMounted,onUnmounted} from 'vue'
import QRCode from 'qrcode'
import {state,request,command} from './state'
const error=ref('')
const qr=ref('')
const expired=ref(false)
let timer,closed=false
async function enter(){
  const result=await command('init',{room:''})
  if (!result) throw new Error('无法进入厨房，请重试')
  state.page=!state.kitchen && state.platform?'overview':'recipes'
}
async function start(auto=false) {
  clearTimeout(timer)
  error.value=''
  expired.value=false
  qr.value=''
  try {
    const info=await request('auth/info',{},localStorage.getItem('ss-session'))
    state.local=info.local
    if (info.loggedIn) return await enter()
    if (info.local) {
      if (!auto) return
      let token=localStorage.getItem('ss-session')
      if (!token) {
        token=(await request('session')).token
        localStorage.setItem('ss-session',token)
      }
      await request('auth/local',{},token)
      return await enter()
    }
    const {scan,key}=await request('auth/qr')
    qr.value=await QRCode.toDataURL('sishi-login:'+scan,{margin:1,width:208})
    async function poll(){
      if (closed) return
      try {
        const status=await request('auth/poll',{key})
        if (status.expired) expired.value=true
        else if (status.ok) await enter()
        else timer=setTimeout(poll,1800)
      } catch(err) { error.value=err.message }
    }
    timer=setTimeout(poll,1800)
  } catch(err) {error.value=err.message}
}
onMounted(()=>start(!sessionStorage.getItem('sishi-logout')))
onUnmounted(()=>{closed=true;clearTimeout(timer)})
function preview(){
  sessionStorage.removeItem('sishi-logout')
  start(true)
}
</script>
<template>
  <main class="login">
    <section>
      <div class="brand"><img src="/static/icons/logo.svg" alt="">四时三餐</div>
      <template v-if="error"><p>{{error}}</p><el-button @click="start(true)">重新连接</el-button></template>
      <template v-else-if="qr">
        <h2>扫码登录厨房工作台</h2>
        <img v-if="!expired" :src="qr" width="208" height="208" alt="登录二维码">
        <el-button v-else @click="start()">二维码过期，点击刷新</el-button>
        <p>在小程序中点头像，选择「扫码登录电脑工作台」。请在自己的电脑上操作。</p>
      </template>
      <el-button v-else-if="state.local" type="primary" @click="preview">进入本机预览</el-button>
      <p v-else>正在打开工作台…</p>
    </section>
  </main>
</template>
