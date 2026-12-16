<script setup>
import {computed,ref} from 'vue'
import {k,icon,toast} from '@/stores'
import {api} from '@/api'
import {meetingInfo} from '@/utils/meeting'

const props=defineProps({form:Object})
const recent=computed(()=>{
  const places=new Map()
  for(const item of k.value.events) {
    if(item.place && item.place!=='地点待定' && item.place!==k.value.name && !places.has(item.place)) places.set(item.place,item)
  }
  return [...places.values()].slice(0,5)
})
const loading=ref(false)
async function reuse(meal){
  if(loading.value)return
  loading.value=true
  try {
    const res=await api({op:'state',room:k.value.id,meal:meal.id})
    const {address,arrival,point}=meetingInfo(res.meal.message)
    Object.assign(props.form,{place:res.meal.place,address,arrival,point})
  }catch(err){toast(err.message || '请手动填写地点')}
  finally{loading.value=false}
}
function mapPick(){
  // #ifdef MP-WEIXIN
  if(typeof uni.chooseLocation!=='function') return toast('暂时无法选点，请手动填写')
  uni.chooseLocation({
    success({name,address,latitude,longitude}){
      Object.assign(props.form,{place:(name||address).slice(0,50),address:address||'',point:{latitude,longitude},arrival:''})
    },
    fail(err){if(!/cancel/.test(err.errMsg||''))toast('地图暂不可用，请手动填写地点')}
  })
  // #endif
}
</script>

<template>
  <view class="spread label">
    <text>在哪儿吃</text>
    <!-- #ifdef MP-WEIXIN -->
    <button class="line gap-xs link" @tap="mapPick"><image class="small" :src="icon('pin')"/>地图选点</button>
    <!-- #endif -->
  </view>
  <view class="line wrap gap-xs mb" v-if="recent.length">
    <button v-for="item in recent" :key="item.id" class="chip truncate" :disabled="loading" @tap="reuse(item)">{{item.place}}</button>
  </view>
  <input class="field" v-model="form.place" maxlength="50" placeholder="地点简称，如阿屿家 · 云栖花园"/>
  <input class="field mt" v-model="form.address" @input="form.point=null" maxlength="90" placeholder="详细地址（选填）"/>
  <view v-if="form.point" class="spread mt dim">已选位置，可导航<button class="link" @tap="form.point=null">移除定位</button></view>
  <input class="field mt" v-model="form.arrival" maxlength="64" placeholder="碰面说明，如东门见（选填）"/>
  <view class="dim mt">首页显示简称，地址和碰面说明仅受邀人可见。</view>
</template>
