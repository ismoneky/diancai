<script setup>
import { icon } from '@/utils/display'

defineProps({ active:Boolean, name:String })
defineEmits(['toggle'])
</script>

<template>
  <button class="want-button center" :aria-pressed="active"
    :aria-label="(active?'取消想吃，':'想吃，')+name" @tap="$emit('toggle')">
    <image class="ico" :src="icon(active?'heart-filled':'heart')" aria-hidden="true"/>
    <text v-if="!active">想吃</text>
  </button>
</template>
