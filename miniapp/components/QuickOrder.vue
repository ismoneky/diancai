<script setup>
import {computed,reactive,ref,onMounted} from 'vue'
import {api} from '@/api'
import {s,e,k,me,photo,close,doIt,when,dishByline,top} from '@/stores'
import {onTable} from '@/utils/meeting'
import Sheet from './Sheet.vue'
import OrderOptions from './OrderOptions.vue'
import WantButton from './WantButton.vue'

const props=defineProps({data:Object})
const {recipe,meal,from,preference}=props.data
const dialog=top.value
const room=k.value.id
const other=!!from && from!==room
const order=reactive({preference:(preference||'').slice(0,60),cook:other,bring:false,allowSave:false})
const external=ref(null)
const target=computed(()=>meal?external.value:e.value)
const existing=computed(()=>onTable(target.value,recipe.name))
const eligible=computed(()=>target.value?.stage==='open' && target.value.answers[me.value.id]==='yes')
const error=ref('')
onMounted(async()=>{
  if(!meal)return
  try{external.value=(await api({op:'state',room,meal:meal.id})).meal}
  catch(err){error.value=err.message||'暂时无法读取菜单'}
})
async function submit(){
  if(!eligible.value || s.busy || (existing.value && !existing.value.selected))return
  const id=target.value.id
  const dish=existing.value
  const ok=dish
    ? await doIt('fan',{meal:id,dish:dish.id})
    : await doIt('addDish',{meal:id,recipeId:recipe.id,from:from||room,...order},'已加菜')
  if(!ok)return
  if(meal && s.meal?.id===id) {
    external.value=s.meal
    s.meal=null
  }
  if(!dish && top.value===dialog)close()
}
</script>
<template>
  <Sheet :title="recipe.name" @close="close">
    <view v-if="error" class="hint">{{error}}</view>
    <view v-else-if="!target" class="dim">加载菜单…</view>
    <view v-else-if="!eligible" class="hint">暂时不能点菜</view>
    <template v-else>
      <view class="line gap">
        <image class="thumb" :src="photo(recipe.image)" mode="aspectFill"/>
        <view class="grow"><view class="h3">{{target.title}}</view><view class="dim">{{when(target.date)}} {{target.time}} · {{target.place}}</view></view>
      </view>
      <template v-if="existing">
        <view v-if="!existing.selected" class="hint mt">这次不做，可请发起人放回菜单。</view>
        <view v-else-if="existing.preference" class="hint mt">口味 · {{existing.preference}}</view>
      </template>
      <OrderOptions v-else :order="order" :other="other"/>
    </template>
    <template #foot>
      <button v-if="error || (target && !eligible) || (existing && !existing.selected)" class="secondary full" @tap="close()">关闭</button>
      <view v-else-if="existing" class="spread">
        <text class="dim">{{dishByline(existing)}}</text>
        <WantButton :name="existing.name" :active="existing.fans.includes(me.id)" @toggle="submit"/>
      </view>
      <button v-else-if="eligible" class="primary full" :disabled="s.busy" @tap="submit">加菜</button>
    </template>
  </Sheet>
</template>
