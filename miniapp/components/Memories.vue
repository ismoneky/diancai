<script setup>
import { ref,computed,watch } from 'vue'
import { s,k,e,me,manages,member,face,doIt,confirm,toast,icon,nowDate,photoRefresh } from '@/stores'
import { choosePhoto,previewMode } from '@/api'
import { usePhotos } from '@/composables/usePhotos'
const text=ref('')
const photo=ref(false)
let image=''
const {photos,error,reset,load,recover,preview}=usePhotos(()=>({op:'photos',meal:e.value.id}))
const busy=ref(false)
const done=computed(()=>e.value.stage==='done')
const ratings=computed(()=>Object.values(e.value.rating))
const average=computed(()=>ratings.value.length?(ratings.value.reduce((s,v)=>s+v,0)/ratings.value.length).toFixed(1):'')
async function publish(){
  if (e.value.published || await confirm('与所有受邀人分享？','这次小聚的受邀人都可以查看照片、留言和评分。请先征得大家同意。'))
    doIt('publicMemory',{published:!e.value.published})
}
async function choose(){
  if (busy.value) return
  busy.value=true
  try {
    image=await choosePhoto() || ''
    photo.value=!!image
  } catch(err){toast(err.message || '无法读取照片')}
  finally {busy.value=false}
}
function clearPhoto(){image='';photo.value=false}
async function save(){
  if (busy.value || s.busy) return
  busy.value=true
  try {
    if (await doIt('remember',{text:text.value,image},'回忆已保存')) {
      text.value=''
      clearPhoto()
    }
  } finally {busy.value=false}
}
async function forget(m){
  if (await confirm('移除这条回忆？')) doIt('forget',{item:m.id})
}
watch([()=>e.value?.memories.map(m=>m.photo).filter(Boolean).join(','),photoRefresh,
  ()=>k.value.id,()=>me.value.id,()=>e.value?.id,()=>s.offline],([ids])=>{
  reset()
  if (ids) load()
},{immediate:true})
</script>

<template>
  <view class="spread wrap section-head">
    <view class="h2">食光旧事</view>
    <view v-if="average" class="dim">{{average}} 分 · {{ratings.length}} 人评价</view>
  </view>
  <view v-if="previewMode" class="hint mb">照片和留言仅存本机。</view>
  <view v-else class="hint spread wrap mb">
    <text>{{e.published?'所有受邀人可见':'仅赴约人可见'}}</text>
    <button v-if="done && manages && e.canRemember" class="link" @tap="publish">{{e.published?'改为仅赴约人可见':'向受邀人公开'}}</button>
  </view>
  <view v-if="e.canRemember && (done || e.date===nowDate())" class="wish-card mb">
    <view v-if="done" class="line gap-xs mb">
      <text class="dim">打分</text>
      <button class="star" v-for="i in 5" :key="i" :aria-label="i+' 星'" :class="{lit:e.rating[me.id]>=i}" @tap="doIt('rate',{stars:i})">★</button>
    </view>
    <textarea class="field" v-model="text" maxlength="300" placeholder="有哪一刻，想留给以后的我们？"/>
    <view class="spread mt">
      <button v-if="photo" class="link" @tap="clearPhoto">移除照片</button>
      <button v-else class="line gap-xs link" @tap="choose"><image :src="icon('photo')" class="ico"/>加照片</button>
      <button class="primary compact" :disabled="busy || s.busy || (!text.trim()&&!photo)" @tap="save">{{busy?'请稍候…':'留下回忆'}}</button>
    </view>
  </view>
  <button v-if="error" class="text-action" @tap="load">重新加载照片</button>
  <view class="wish-card mb" v-for="m in e.memories" :key="m.id">
    <view class="line gap">
      <image class="avatar" :src="face(member(m.author).avatar)"/>
      <view class="grow">{{member(m.author).name}}</view>
      <button class="text-action" v-if="m.author===me.id || manages" @tap="forget(m)">移除</button>
    </view>
    <view class="mt" v-if="m.text">{{m.text}}</view>
    <image v-if="m.photo && photos[m.photo]" class="memory-photo mt" :src="photos[m.photo]" mode="widthFix" @error="recover" @tap="preview(m.photo)"/>
  </view>
  <view v-if="!e.memories.length" class="empty">{{e.canRemember || e.published?'留下第一条回忆吧':'本次回忆仅赴约人可见'}}</view>
</template>
