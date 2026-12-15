<script setup>
import { reminder, icon, toast } from '@/stores'

defineProps({ settings:Boolean })
function choose(enabled) {
  if (!reminder.choose(enabled)) return toast('未能保存，请稍后再试')
  if (enabled) toast('已在本机勾选，仅供演示')
}
</script>

<template>
  <view class="invite-reminder line" :class="{ 'reminder-settings':settings }">
    <button class="line grow" :aria-pressed="reminder.choice==='on'" @tap="choose(reminder.choice!=='on')">
      <view class="box center" :class="{on:reminder.choice==='on'}">
        <image v-if="reminder.choice==='on'" class="small white-ico" :src="icon('check')"/>
      </view>
      <view class="grow">
        <view class="reminder-label">{{settings?'下次有约，提醒我':'下次有人喊你吃饭，记得提醒你。'}}</view>
        <view class="dim">仅本机演示，不发送微信通知</view>
      </view>
    </button>
    <button v-if="!settings" class="center close" aria-label="不再提示" @tap="choose(false)">
      <image class="tiny" :src="icon('close')"/>
    </button>
  </view>
</template>

<style>
.invite-reminder { gap:4px; padding:4px 8px 4px 4px; margin:12px 0; background:var(--light); border-radius:14px; }
.invite-reminder .line { padding:8px 10px; border-radius:10px; gap:11px; --press-fill:var(--press-tint); --press-opacity:1; }
.invite-reminder .close { --press-fill:var(--stroke); }
.invite-reminder .reminder-label { font-size:14px; font-weight:550; }
.invite-reminder .dim { font-size:12px; margin-top:1px; }
.invite-reminder.reminder-settings { margin-top:24px; }
</style>
