<script setup>
import { member,face } from '../store'
defineProps({ids:{type:Array,default:()=>[]}})
</script>
<template>
  <view class="faces line">
    <image v-for="uid in ids.slice(0,5)" :key="uid" :src="face(member(uid).avatar)" class="avatar" />
  </view>
</template>
