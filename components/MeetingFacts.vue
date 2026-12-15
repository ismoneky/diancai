<script setup>
import {computed,ref} from 'vue'
import {meetingInfo} from '@/utils/meeting'
import {icon,fullDate,toast} from '@/stores'
const props=defineProps({meal:Object,compact:Boolean})
const info=computed(()=>meetingInfo(props.meal.message))
const expanded=ref(false)
function copy(){
  const text=[props.meal.place,info.value.address,info.value.arrival].filter(Boolean).join(' ')
  uni.setClipboardData({data:text,fail:()=>toast('复制失败，请长按地址复制')})
}
function navigate(){
  if (!info.value.point) return
  uni.openLocation({...info.value.point,name:props.meal.place,address:info.value.address,scale:17,
    fail:()=>toast('地图未能打开，可复制地址')})
}
</script>
<template>
  <view class="meeting-facts" :class="{slim:compact}">
    <view class="line gap-xs"><image class="small" :src="icon('clock')"/>{{fullDate(meal.date)}}　{{meal.time}}</view>
    <view class="spread meeting-location">
      <button class="line gap-xs grow" v-if="compact" @tap="expanded=!expanded" :aria-expanded="expanded">
        <image class="small" :src="icon('pin')"/><text class="truncate">{{meal.place || '地点待定'}}</text>
        <image class="tiny" :src="icon('down')" :class="{reverse:expanded}"/>
      </button>
      <view class="line gap-xs grow" v-else><image class="small" :src="icon('pin')"/>{{meal.place || '地点待定'}}</view>
      <!-- #ifdef MP-WEIXIN -->
      <button v-if="info.point" class="link" @tap="navigate">导航</button>
      <!-- #endif -->
      <button v-if="(!compact||expanded) && meal.place && meal.place!=='地点待定'" class="link" @tap="copy">复制地址</button>
    </view>
    <view class="meet-extra" v-if="!compact||expanded">
      <text v-if="info.address" user-select>{{info.address}}</text>
      <text v-if="info.arrival">{{info.arrival}}</text>
      <text v-if="!info.address&&!info.arrival&&!info.point">具体碰面位置请与发起人确认。</text>
    </view>
  </view>
</template>
