<script setup>
import {computed,ref,watch} from 'vue'
import {api,photoURL} from '@/api'
import {s,k,me,art,member,visit,showMeal,fullDate,family} from '@/stores'
import {memoriesOf} from '@/utils/meeting'

const props=defineProps({meals:Array,filtered:Boolean})
const limit=ref(6)
const visible=computed(()=>props.meals.slice(0,limit.value))
const stats=computed(()=>memoriesOf(k.value.events,me.value.id))
const more=ref(false)
const snippets=ref({})
function month(date){return date.slice(0,4)+' 年 '+Number(date.slice(5,7))+' 月'}
function names(m){return m.menu.slice(0,3).map(d=>d.name).join('、')+(m.menu.length>3?'…':'')}

// 只按需读取已获准查看的回忆，不把相片和留言写进首页缓存。
watch(()=>[k.value.id,me.value.id,s.offline,...visible.value.map(m=>m.id+':'+m.memoryCount+':'+m.published+':'+m.people.includes(me.value.id))].join('|'),async (_,old,cleanup)=>{
  let stale=false
  cleanup(()=>{stale=true})
  snippets.value={}
  if(s.offline)return
  const room=k.value.id
  for(const meal of visible.value){
    if(stale) return
    if(!meal.memoryCount||(!meal.published&&!meal.people.includes(me.value.id))) continue
    try{
      const {meal:detail}=await api({op:'state',room,meal:meal.id})
      if(stale)return
      const list=[...detail.memories].reverse()
      const quote=list.find(m=>m.text)
      const photo=list.find(m=>m.photo)
      if(quote) snippets.value[meal.id]={quote:quote.text,author:member(quote.author).name}
      if(photo){
        const {photos}=await api({op:'photos',room,meal:meal.id})
        if(stale)return
        if(photos?.[photo.photo]) snippets.value[meal.id]={...snippets.value[meal.id],picture:photoURL(photos[photo.photo])}
      }
    }catch{ /* 无权访问或图片失效时，保留请柬封面。 */ }
  }
},{immediate:true})
</script>
<template>
  <view class="album">
    <view v-if="!filtered && stats.first" class="album-stats">
      <button class="spread full" @tap="more=!more" :aria-expanded="more">
        <view class="line stats">
          <view v-for="(label,i) in ['一起吃饭','尝过的菜','我的掌勺']" :key="label"><text>{{stats.counts[i]}}</text>{{label}}</view>
        </view>
        <text class="link">{{more?'收起':'足迹'}}</text>
      </button>
      <view v-if="more" class="hint mt">
        <view>第一次同桌 · {{stats.first}}</view>
        <view v-if="stats.friend">和{{member(stats.friend[0]).name}}一起吃了 {{stats.friend[1]}} 顿饭</view>
        <view v-if="stats.usual">最常上桌 · {{stats.usual[0]}}，吃过 {{stats.usual[1]}} 次</view>
        <view v-if="stats.favorite">我的拿手菜 · {{stats.favorite}}，{{stats.votes}} 人想吃</view>
      </view>
    </view>
    <view v-for="(m,i) in visible" :key="m.id" class="memory-entry">
      <view v-if="!filtered && (!i || month(m.date)!==month(visible[i-1].date))" class="album-month">{{month(m.date)}}</view>
      <button class="full" @tap="showMeal(m.id,'memory')">
        <image class="album-art" mode="aspectFill" :src="snippets[m.id]?.picture || art(m.theme)" @error="snippets[m.id] && (snippets[m.id].picture='')"/>
        <view class="h3 mt">{{m.title}}</view>
        <view class="dim">{{fullDate(m.date)}} · {{m.place}} · {{m.people.length}} 人相聚</view>
        <view v-if="snippets[m.id]?.quote" class="album-quote">「{{snippets[m.id].quote}}」 — {{snippets[m.id].author}}</view>
        <view v-else class="dim mt">{{names(m) || '那天，我们一起吃了顿饭。'}}</view>
      </button>
      <view class="spread mt">
        <button class="text-action" @tap="showMeal(m.id)">看菜单</button>
        <button v-if="family" class="link" @tap="visit('create',{meal:m.id,again:1})">再约一次</button>
      </view>
    </view>
    <button v-if="meals.length>limit" class="secondary full mt" @tap="limit+=6">更早的回忆</button>
  </view>
</template>
