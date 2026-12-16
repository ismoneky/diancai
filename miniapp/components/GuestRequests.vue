<script setup>
import { e, s, me, face, confirm, doIt } from '@/stores'

async function review(person,accept) {
  if (s.busy) return
  if (!accept && !await confirm('婉拒'+person.name+'？','对方将无法通过这封请柬参加本次小聚。','婉拒')) return
  await doIt('reviewSeat',{uid:person.id,accept},accept?'已为'+person.name+'留座':'已婉拒')
}
</script>
<template>
  <view v-if="e?.host===me.id && e.requests?.length" class="mt">
    <view class="h3">等你确认 · {{e.requests.length}}</view>
    <view class="dim mt">确认后可看地点、点菜、留照片，不会加入厨房。</view>
    <view class="row line gap-xs" v-for="person in e.requests" :key="person.id">
      <image class="avatar" :src="face(person.avatar)"/>
      <text class="truncate grow">{{person.name}}</text>
      <button class="text-action" :disabled="s.busy" @tap="review(person,false)">婉拒</button>
      <button class="primary compact" :disabled="s.busy" @tap="review(person,true)">同意</button>
    </view>
  </view>
</template>
