<script setup>
const props=defineProps({ order:Object, other:Boolean })
const tastes=['少油','少盐','少辣','不放香菜']
function toggleTaste(taste){
  const values=props.order.preference.split(/[，,、]/).map(item=>item.trim()).filter(Boolean)
  const next=values.includes(taste)?values.filter(item=>item!==taste):[...values,taste]
  if(next.join('，').length>60) return uni.showToast({title:'口味备注最多 60 字',icon:'none'})
  props.order.preference=next.join('，')
}
function chosen(taste){return props.order.preference.split(/[，,、]/).some(item=>item.trim()===taste)}
</script>

<template>
  <view class="label">口味</view>
  <view class="line gap-xs wrap mb">
    <button class="chip" v-for="taste in tastes" :key="taste" :class="{picked:chosen(taste)}" @tap="toggleTaste(taste)">{{taste}}</button>
  </view>
  <input class="field" v-model="order.preference" maxlength="60" placeholder="其他口味偏好"/>
  <button class="toggle line gap" @tap="order.cook=!order.cook">
    <view class="box center" :class="{on:order.cook}">{{order.cook?'✓':''}}</view>我来做
  </button>
  <button v-if="order.cook" class="toggle line gap" @tap="order.bring=!order.bring">
    <view class="box center" :class="{on:order.bring}">{{order.bring?'✓':''}}</view>自带食材
  </button>
  <button v-if="other" class="toggle line gap" @tap="order.allowSave=!order.allowSave">
    <view class="box center" :class="{on:order.allowSave}">{{order.allowSave?'✓':''}}</view>允许对方厨房创建人收录
  </button>
</template>
