<script setup>
import {computed, ref, watch} from 'vue'
import PageShell from '@/components/PageShell.vue'
import {usePage} from '@/composables/usePage'
import {k,me,visit,photo,toast,wantRecipe,icon} from '@/stores'
import {suggestMenu,swapDish} from '@/utils/picks'

defineOptions({inheritAttrs:false})
const people=ref(2)
const balance=ref('均衡')
const minutes=ref(0)
const ids=ref([])
const keep=ref([])
const choices=computed(()=>ids.value.map(id=>k.value.recipes.find(r=>r.id===id)).filter(Boolean))
const recent=computed(()=>new Set(k.value.events.filter(m=>m.stage==='done'&&m.people.includes(me.value.id))
  .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3).flatMap(m=>m.menu.map(d=>d.name))))
function refresh(){
  const list=suggestMenu(k.value.recipes,{people:people.value,balance:balance.value,minutes:minutes.value,
    recent:recent.value,previous:ids.value,keep:choices.value.filter(t=>keep.value.includes(t.id))})
  ids.value=list.map(r=>r.id)
  keep.value=keep.value.filter(id=>ids.value.includes(id))
}
function replace(index){
  const next=swapDish(k.value.recipes,choices.value,index,minutes.value,recent.value)
  if(!next)return toast('暂无其他菜，试试放宽用时')
  ids.value=choices.value.map((item,i)=>i===index?next.id:item.id)
}
function lock(id) {
  keep.value=keep.value.includes(id)?keep.value.filter(t=>t!==id):[...keep.value,id]
}
watch([people,balance,minutes],refresh)
const {page,reload,top}=usePage('today',refresh)
</script>
<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''"/>
  <PageShell :page="page" @retry="reload" title="今日吃什么" fallback="kitchen">
    <view class="serif suggestion-title">不知今日吃什么，且问四时。</view>
    <view class="spread">
      <text>几个人吃</text>
      <view class="line gap"><button class="chip" :disabled="people<=1" @tap="people--" aria-label="少一人">−</button>
        <text>{{people}} 人</text><button class="chip" :disabled="people>=8" @tap="people++" aria-label="多一人">＋</button>
      </view>
    </view>
    <view class="line wrap gap-xs mt">
      <text class="grow dim">搭配</text>
      <button v-for="key in ['均衡','偏素','偏荤']" :key="key" class="chip" :class="{active:balance===key}" @tap="balance=key">{{key}}</button>
    </view>
    <view class="label">每道菜用时</view>
    <view class="line wrap gap-xs">
      <button v-for="time in [0,15,30,60]" :key="time" class="chip" :class="{active:minutes===time}" @tap="minutes=time">{{time?time+'分钟内':'不限'}}</button>
    </view>
    <view class="spread suggestion-head"><view class="h3">{{choices.length?'今天这 '+choices.length+' 道':'今日菜单'}}</view>
      <button v-if="choices.length" class="line link gap-xs" @tap="refresh"><image class="small" :src="icon('refresh')"/>换一桌</button>
    </view>
    <view v-if="choices.length" class="dim">尽量避开最近三次小聚吃过的菜。喜欢的菜可以点「保留」。</view>
    <view v-for="(r,i) in choices" :key="r.id" class="row spread">
      <button class="line gap grow" @tap="visit('recipe',{recipe:r.id})">
        <image class="thumb" mode="aspectFill" :src="photo(r.image)"/>
        <view class="grow"><view class="truncate">{{r.name}}</view><view class="dim">{{r.category||'家常菜'}}{{r.minutes?' · '+r.minutes+' 分钟':''}}</view></view>
      </button>
      <view class="line gap">
        <button class="text-action" :class="{liked:keep.includes(r.id)}" @tap="lock(r.id)">{{keep.includes(r.id)?'✓ 保留':'保留'}}</button>
        <button class="link" v-if="!keep.includes(r.id)" @tap="replace(i)">换道</button>
        <button class="link" v-else @tap="wantRecipe(r)">想吃</button>
      </view>
    </view>
    <view v-if="!choices.length" class="empty">{{k.recipes.length?'没有符合条件的菜，试试不限时。':'先在厨房添几道喜欢的菜吧。'}}</view>
  </PageShell>
</template>
