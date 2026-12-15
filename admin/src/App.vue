<script setup>
import {ref,computed} from 'vue'
import {ElMessage} from 'element-plus'
import {Notebook,Calendar,User,DataAnalysis,Collection,Setting,SwitchButton,ArrowRight,
  ArrowDown,House,Refresh,Menu,TopRight,Close} from '@element-plus/icons-vue'
import {state as s,command,request,face,confirmAction} from './state'
import Login from './Login.vue'
import Cookbook from './Cookbook.vue'
import Gatherings from './Gatherings.vue'
import Members from './Members.vue'
import Platform from './Platform.vue'

const previewURL=import.meta.env.DEV ? 'http://127.0.0.1:3211/' : '/'
const open=ref(false)
const reloading=ref(false)
const version=ref(0)
const nav=[
  {name:'厨房工作台',items:[['recipes','私房食谱',Notebook],['meals','小聚安排',Calendar],['members','家人与好友',User]]},
  {name:'平台管理',items:[['overview','数据与账号',DataAnalysis],['library','公共菜谱',Collection],['settings','平台设置',Setting]]}
]
const current=computed(()=>nav.find(n=>n.items.some(i=>i[0]===s.page)))
const title=computed(()=>current.value.items.find(i=>i[0]===s.page)[1])
function go(id) {
  open.value=false
  s.page=id
  document.title=title.value+' · 四时三餐'
  window.scrollTo(0,0)
}
async function refresh(room='') {
  if (reloading.value) return
  reloading.value=true
  const result=await command('init',{room})
  if (result) {
    if (!s.kitchen && s.platform) go('overview')
    version.value++
    if (!room) ElMessage.success('已刷新')
  }
  reloading.value=false
}
async function logout(){
  if (!await confirmAction('退出工作台','确认在这台电脑上退出登录？','退出')) return
  try {
    await request('auth/logout')
    sessionStorage.setItem('sishi-logout','1')
    window.location.reload()
  } catch(err) {ElMessage.error(err.message)}
}
</script>

<template>
  <Login v-if="!s.me"/>
  <div v-else class="layout">
    <button v-if="open" aria-label="关闭导航" class="scrim" @click="open=false"/>
    <aside :class="{visible:open}">
      <div class="brand"><img alt="" src="/static/icons/logo.svg">四时三餐
        <button class="mobile icon-btn" @click="open=false" aria-label="关闭导航"><el-icon><Close/></el-icon></button>
      </div>
      <el-dropdown v-if="s.kitchen" trigger="click" @command="id=>{refresh(id);go('recipes')}">
        <button class="switcher"><el-icon><House/></el-icon><span class="clip">{{s.kitchen.name}}</span><el-icon><ArrowDown/></el-icon></button>
        <template #dropdown>
          <el-dropdown-menu><el-dropdown-item v-for="room in s.rooms" :key="room.id" :command="room.id" :disabled="room.id===s.kitchen.id">{{room.name}}</el-dropdown-item></el-dropdown-menu>
        </template>
      </el-dropdown>
      <nav v-for="group in nav.filter((_,i)=>i===0?s.kitchen || !s.platform:s.platform)" :key="group.name">
        <small>{{group.name}}</small>
        <button v-for="[id,label,icon] in group.items" :key="id" :class="{active:s.page===id}" @click="go(id)">
          <el-icon><component :is="icon"/></el-icon>{{label}}
        </button>
      </nav>
      <div class="account row">
        <img :src="face(s.me.avatar)" class="avatar" alt="">
        <div class="grow clip">{{s.me.name || '新朋友'}}<small>{{s.platform?'平台管理员':s.kitchen?'厨房创建人':'厨房好友'}}</small></div>
        <button class="icon-btn" aria-label="退出登录" title="退出登录" @click="logout"><el-icon><SwitchButton/></el-icon></button>
      </div>
    </aside>
    <main class="main">
      <header class="topbar row">
        <button class="mobile icon-btn" aria-label="打开导航" @click="open=true"><el-icon><Menu/></el-icon></button>
        <span class="crumb">{{current.name}}</span><el-icon class="crumb"><ArrowRight/></el-icon>
        <span class="grow">{{title}}</span>
        <template v-if="s.local">
          <span class="preview">本机预览</span>
          <a :href="previewURL" target="_blank" rel="noopener" class="row preview-url">查看小程序<el-icon><TopRight/></el-icon></a>
        </template>
        <button class="icon-btn" title="刷新数据" aria-label="刷新数据" @click="refresh(s.kitchen?.id)">
          <el-icon :class="{'is-loading':reloading}"><Refresh/></el-icon>
        </button>
      </header>
      <div class="content" :key="s.page+version">
        <div v-if="current===nav[0] && !s.kitchen" class="empty">还没有可以管理的厨房，请在小程序创建家庭厨房。</div>
        <Cookbook v-else-if="s.page==='recipes' || s.page==='library'" :library="s.page==='library'"/>
        <Gatherings v-else-if="s.page==='meals'"/>
        <Members v-else-if="s.page==='members'" />
        <Platform v-else/>
      </div>
    </main>
  </div>
</template>
