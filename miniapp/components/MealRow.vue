<script setup>
import {computed} from 'vue'
import {me,member,when,visit,showMeal,icon,art} from '@/stores'
import {mealStatus} from '@/utils/meeting'
import Faces from './Faces.vue'
const props=defineProps({meal:Object,featured:Boolean})
const status=computed(()=>mealStatus(props.meal,me.value.id))
const mine=computed(()=>props.meal.menu.filter(d=>d.cook===me.value.id).length)
const time=computed(()=>{
  const m=props.meal
  const date=when(m.date)
  return (date==='今天' && m.time>='17:00'?'今晚':date)+' '+m.time
})
const sender=computed(()=>props.meal.host===me.value.id?'我发起':member(props.meal.host).name+'邀我')
const waiting=computed(()=>status.value==='待回应'||status.value==='待定')
function invite(){visit('invitation',{meal:props.meal.id})}
function enter(){waiting.value || props.meal.pendingCount?invite():showMeal(props.meal.id)}
</script>
<template>
  <view class="event-row gathering line full" :class="{featured}">
    <button class="event-thumb" @tap="enter" :aria-label="meal.title"><image class="cover" mode="aspectFill" :src="art(meal.theme)" /></button>
    <view class="grow">
      <button class="full" @tap="enter">
        <view class="spread event-title">
          <text class="h3">{{time}}</text>
          <text v-if="meal.pendingCount" class="pending">{{meal.pendingCount}} 人等你确认</text>
          <text v-else-if="status!=='我发起'" :class="waiting?'pending':'dim'">{{status}}</text>
        </view>
        <view class="dim truncate event-who">{{sender}} · {{meal.title}}</view>
      </button>
      <button class="line gap-xs full event-place" @tap="invite" :aria-label="'查看地点和请柬，'+meal.place">
        <image class="small" :src="icon('pin')"/>
        <text class="truncate">{{meal.place || '地点待定'}}</text><image class="tiny" :src="icon('right')"/>
      </button>
      <button class="line byline full" @tap="enter">
        <Faces :ids="meal.people" />
        <text class="dim">{{meal.people.length}} 人赴约 · {{meal.total}} 道菜</text>
        <text v-if="mine" class="dim chef-count">我做 {{mine}} 道</text>
      </button>
    </view>
  </view>
</template>
