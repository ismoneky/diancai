<script setup>
import { icon } from '@/utils/display'
defineProps({title:String})
defineEmits(['close'])
</script>

<template>
  <view class="veil" @tap="$emit('close')">
    <view class="dialog" role="dialog" :aria-label="title" @tap.stop>
      <view class="spread dialog-head">
        <text class="h2">{{ title }}</text>
        <button class="close center" aria-label="关闭" @tap="$emit('close')"><image class="ico" :src="icon('close')"/></button>
      </view>
      <scroll-view class="dialog-scroll" scroll-y>
        <view class="dialog-inner"><slot /></view>
      </scroll-view>
      <view class="dialog-foot"><slot name="foot"/></view>
    </view>
  </view>
</template>
