<script setup>
import { close, icon } from '../store'
defineProps({title:String, wide:Boolean})
</script>

<template>
  <view class="veil" @tap="close()">
    <view class="dialog" :class="{ wide }" @tap.stop>
      <view class="spread dialog-head">
        <text class="h2">{{ title }}</text>
        <button class="close center" aria-label="关闭" @tap="close()"><image class="ico" :src="icon('close')"/></button>
      </view>
      <scroll-view class="dialog-scroll" scroll-y>
        <view class="dialog-inner"><slot /></view>
      </scroll-view>
      <view class="dialog-foot"><slot name="foot"/></view>
    </view>
  </view>
</template>
