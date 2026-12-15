<script setup>
import { ref, computed } from 'vue'
import { onLoad, onShow, onHide, onUnload, onPullDownRefresh, onShareAppMessage } from '@dcloudio/uni-app'
import { s,me,k,top,family,open,close,nav,bootstrap,refresh,icon,face,shareParams } from '../../store'
import Calendar from '../../components/Calendar.vue'
import Books from '../../components/Books.vue'
import Dinner from '../../components/Dinner.vue'
import Basic from '../../components/Basic.vue'
import Plan from '../../components/Plan.vue'
import Recipes from '../../components/Recipes.vue'

const tabs=[['home','table','四季有约','小聚'],['kitchen','wok','我的厨房','厨房'],['wishes','heart','许愿池','许愿池'],['past','photo','餐桌回忆','回忆']]
const recipeTypes=['recipe','editRecipe','cook','addDish','search','online']
const dialogs = computed(()=>s.dialogs.slice(-1))
const pending = computed(()=> k.value.events.filter(item=>item.stage!=='done' && !item.answers[me.value.id]).length)
const historyTab = computed(()=>s.tab==='past')
const inset = ref(0)
const navHeight = ref(60)
// #ifdef MP-WEIXIN
inset.value = uni.getWindowInfo().statusBarHeight || 0
const capsule=uni.getMenuButtonBoundingClientRect()
navHeight.value = Math.max(44,2*(capsule.top-inset.value)+capsule.height)
// #endif

let options={}
let timer
onLoad(params=>{options=params || {}; bootstrap(options)})
onShow(()=>{
  if (!s.loading) refresh()
  clearInterval(timer)
  timer=setInterval(()=>{if (s.meal && !s.loading && !s.offline) refresh()},45000)
})
onHide(()=>clearInterval(timer))
onUnload(()=>clearInterval(timer))
onPullDownRefresh(async()=>{try {await refresh()} finally {uni.stopPullDownRefresh()}})
onShareAppMessage(()=>{
  const {title,query}=shareParams()
  return {title,path:'/pages/home/index'+query,imageUrl:'/static/art/garden.jpg'}
})
function goBack(){
  if (s.meal) nav(s.tab)
  else nav('home')
}
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <view class="shell" :class="{ 'kitchen-page': s.tab==='kitchen' && s.kitchen && !s.meal }">
    <view class="mast" :style="{paddingTop:inset+'px'}">
      <view class="frame line navrow" :style="{'--navheight':navHeight+'px'}">
        <button v-if="s.meal" class="mobile-back line" @tap="goBack"><image :src="icon('left')" class="ico" />返回</button>
        <button class="brand line" :class="{hideBrand:s.meal}" @tap="nav('home')">
          <image class="mark" :src="icon('logo')"/><text class="brush">四时三餐</text>
        </button>
        <view v-if="s.kitchen" class="desktop tabs line">
          <button v-for="item in tabs" :key="item[0]" class="tab line" :class="{ current:item[0]===s.tab }" @tap="nav(item[0])">
            {{ item[2] }}
            <view v-if="item[0]==='home' && pending" class="unread" />
          </button>
        </view>
        <view class="line account" v-if="s.me">
          <button v-if="s.kitchen" class="room line" @tap="open('rooms')">
            <text class="truncate">{{ k.name }}</text>
            <image class="tiny" :src="icon('down')" />
          </button>
          <button class="profile" @tap="open('profile')" aria-label="我的资料">
            <image class="avatar" :src="face(me.avatar)" />
          </button>
        </view>
      </view>
    </view>
    <view v-if="s.loading || s.error" class="frame empty">
      <image class="large-icon" src="/static/icons/logo.svg"/>
      <view>{{ s.error || '正在摆好碗筷…' }}</view>
      <button v-if="s.error" class="primary" @tap="bootstrap(options)">重新连接</button>
    </view>
    <view v-else class="frame main">
      <view v-if="s.offline" class="warn spread">当前离线，只能查看已保存的小聚<button @tap="bootstrap()">重新连接</button></view>
      <view v-if="!s.kitchen" class="first">
        <image class="welcome-img" :src="'/static/art/feast.jpg'" mode="aspectFill"/>
        <view class="h1 serif">四时有味，三餐有约。</view>
        <view class="dim">创建自己的家庭厨房，或去朋友家做客。</view>
        <view class="center gap">
          <button class="primary" @tap="open('newKitchen')">创建厨房</button>
          <button class="secondary" @tap="open('join')">加入厨房</button>
        </view>
      </view>
      <Dinner v-else-if="s.meal"/>
      <Calendar v-else-if="s.tab==='home' || historyTab" :key="s.tab" :past="historyTab"/>
      <Books v-else :key="s.tab" class="books-host"/>
    </view>
    <view v-if="s.kitchen && !s.meal" class="mobile-nav">
      <button v-for="item in tabs" :key="item[0]" class="tab" :class="{current:s.tab===item[0]}" @tap="nav(item[0])">
        <image class="ico" :src="icon(item[1])"/>{{ item[3] }}
      </button>
    </view>
    <view v-for="dialog in dialogs" :key="dialog.key">
      <Plan v-if="['plan','invitation'].includes(dialog.type)"/>
      <Recipes v-else-if="recipeTypes.includes(dialog.type)"/>
      <Basic v-else/>
    </view>
  </view>
</template>
