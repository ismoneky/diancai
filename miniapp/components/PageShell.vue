<script setup>
import { computed, watch } from 'vue'
import { navItems, back } from '@/utils/navigation'
import { previewMode, s, me, k, top, open, nav, visit, icon, face, recordMeal, firstPage } from '@/stores'
import QuickDialog from './QuickDialog.vue'
import QuickOrder from './QuickOrder.vue'
import RecordSheet from './RecordSheet.vue'

const props = defineProps({ page:Object, title:String, wide:Boolean, fallback:{type:String, default:'home'} })
defineEmits(['retry'])
const pending = computed(() => k.value.events.some(item => item.stage !== 'done' && (item.pendingCount || !item.answers[me.value.id])))
function select(id) {
  if (id==='record') return recordMeal(props.page.name)
  if (id!==props.page.name) nav(id)
}
const celebrate = computed(()=>firstPage.value && props.page.active && !top.value &&
  ['home','dinner'].includes(props.page.name))
function dismissNote(){ firstPage.value=false }
watch(celebrate,(show,_,cleanup)=>{
  if (!show) return
  const timer=setTimeout(()=>{firstPage.value=false},2800)
  cleanup(()=>{clearTimeout(timer);firstPage.value=false})
},{immediate:true})
let inset = 0
let navHeight = 60
// #ifdef MP-WEIXIN
const statusHeight = uni.getWindowInfo().statusBarHeight || 0
const capsule = uni.getMenuButtonBoundingClientRect()
const hasCapsule = capsule?.height > 0 && capsule.top >= statusHeight
if (props.page.tab) {
  // 主页面整行放在胶囊下方，二级页的返回栏仍与胶囊对齐。
  inset = hasCapsule ? capsule.top + capsule.height + 2 : statusHeight + 44
  navHeight = 44
} else {
  inset = statusHeight
  navHeight = hasCapsule ? Math.max(44, 2 * (capsule.top - statusHeight) + capsule.height) : 44
}
// #endif
</script>

<template>
  <view class="shell" :class="{ 'kitchen-page':page.name==='kitchen' && s.kitchen, 'tab-page':page.tab, 'inner-page':!page.tab, 'narrow-page':!page.tab && !wide }">
    <view class="mast" :style="{paddingTop:inset+'px'}">
      <view class="frame line navrow" :style="{'--navheight':navHeight+'px'}">
        <template v-if="page.tab">
          <button class="brand line" @tap="nav('home')">
            <image class="mark" :src="icon('logo')"/><text class="brush">四时三餐</text>
          </button>
          <!-- #ifdef H5 -->
          <view v-if="s.kitchen" class="desktop tabs line">
            <button v-for="item in navItems" :key="item.id" class="tab line" :class="{current:item.id===page.name}" @tap="select(item.id)">
              <view v-if="item.id==='record'" class="pen-plus" />
              {{item.label}}<view v-if="item.id==='gatherings' && pending" class="unread" />
            </button>
          </view>
          <!-- #endif -->
          <view class="line account" v-if="s.me">
            <button v-if="s.kitchen" class="room line" @tap="visit('settings')" :aria-label="'切换厨房，当前为'+k.name">
              <text class="truncate">{{k.name}}</text><image class="tiny" :src="icon('down')" />
            </button>
            <button class="profile" @tap="open('profile')" aria-label="我的资料">
              <image class="avatar" :src="face(me.avatar)" />
            </button>
          </view>
        </template>
        <template v-else>
          <button class="line page-back" @tap="back(fallback)"><image :src="icon('left')" class="ico" />返回</button>
          <view class="page-title truncate">{{title}}</view>
          <view class="page-end"><slot name="right" /></view>
        </template>
      </view>
    </view>
    <view v-if="page.loading || page.error" class="frame empty">
      <image class="large-icon" src="/static/icons/logo.svg"/>
      <view>{{page.error || '正在摆好碗筷…'}}</view>
      <button v-if="page.error" class="primary" @tap="$emit('retry')">重新连接</button>
      <button v-if="page.error && !page.tab" class="link" @tap="nav('home')">回到首页</button>
    </view>
    <view v-else class="frame main" :style="{'--header-bottom':inset+navHeight+'px'}">
      <view v-if="page.name==='home' && s.settings.notice" class="warn">{{s.settings.notice}}</view>
      <view v-if="s.offline" class="warn spread">当前离线，只能查看已保存的小聚<button @tap="$emit('retry')">重新连接</button></view>
      <view v-if="!s.kitchen && page.name!=='card' && page.name!=='gatherings'" class="first">
        <image class="welcome-img" src="/static/art/feast.jpg" mode="aspectFill"/>
        <view class="h1 serif">四时有味，三餐有约。</view>
        <view class="dim">创建自己的家庭厨房，或加入亲友的厨房。</view>
        <button v-if="me.hasVisits" class="primary mb" @tap="nav('gatherings')">朋友的邀约</button>
        <view class="center gap">
          <button v-if="s.settings.allowCreate!==false" class="primary" @tap="open('newKitchen')">创建厨房</button>
          <button v-if="!previewMode" class="secondary" @tap="open('join')">加入厨房</button>
        </view>
      </view>
      <template v-else>
        <slot />
        <view v-if="$slots.foot" class="page-foot"><slot name="foot" /></view>
      </template>
    </view>
    <view v-if="page.tab && s.kitchen" class="diary-dock">
      <button v-for="item in navItems" :key="item.id" class="dock-item" :class="{chosen:item.id===page.name,'dock-record':item.id==='record'}"
        :aria-label="item.label" :aria-selected="item.id===page.name" @tap="select(item.id)">
        <view v-if="item.id==='record'" class="pen-plus" aria-hidden="true">
          <view class="pen-leaves" />
        </view>
        <view v-else class="dock-icon">
          <image :src="'/static/tabbar/'+item.icon+(item.id===page.name?'-active':'')+'.png'"/>
          <view v-if="item.id==='gatherings' && pending" class="unread"/>
        </view>
        <text>{{item.label}}</text>
      </button>
    </view>
    <button v-if="celebrate" class="first-note brush" @tap="dismissNote">这是我们的第一页。</button>
    <RecordSheet v-if="top?.type==='record' && top.data.from===page.name" :key="top.key" :data="top.data" />
    <template v-else-if="page.active && top && top.type!=='record'">
      <QuickOrder v-if="top.type==='quickOrder'" :data="top.data"/>
      <QuickDialog v-else :key="top.key" />
    </template>
  </view>
</template>
