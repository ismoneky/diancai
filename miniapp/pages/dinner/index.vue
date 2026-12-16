<script setup>
import { onShareAppMessage, onShow, onHide, onPullDownRefresh } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import PageShell from '@/components/PageShell.vue'
import Calendar from '@/components/Calendar.vue'
import { usePage } from '@/composables/usePage'
import { k, nav, shareParams, art, when, icon } from '@/stores'
import { go } from '@/utils/navigation'
import { api, previewMode } from '@/api'

defineOptions({ inheritAttrs:false })
const { page, reload, top } = usePage('gatherings')
const invited=ref([])
// 正式加入后，当前厨房的进行中小聚已有日历入口。
const visits=computed(()=>invited.value.filter(v=>v.room!==k.value.id || v.stage==='done'))
const failed=ref(false)
let seq=0
async function loadVisits() {
  if (previewMode) return
  const current=++seq
  failed.value=false
  try {
    const result=await api({op:'visits'})
    if (current===seq) invited.value=result.visits
  } catch {
    if (current===seq) {invited.value=[];failed.value=true}
  }
}
function enter({room,meal,status,stage}) {
  if (status==='pending') go('card',{room,meal})
  else go('dinner',{room,meal,panel:stage==='done'?'memory':''})
}
onShow(loadVisits)
onHide(()=>{seq++})
onPullDownRefresh(loadVisits)
onShareAppMessage(() => shareParams('gatherings'))
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload">
    <Calendar :key="(k.id || '')+page.today" :has-visits="!!visits.length">
      <template #visits>
        <view v-if="visits.length || failed" class="visit-list">
          <view class="spread">
            <view class="h2">朋友的邀约</view>
            <button class="text-action" @tap="loadVisits">刷新</button>
          </view>
          <view v-if="failed" class="dim mt">暂时没取到请柬，请刷新重试。</view>
          <button v-for="v in visits" :key="v.meal" class="row line gap full" @tap="enter(v)">
            <image class="thumb" :src="art(v.theme)" mode="aspectFill"/>
            <view class="grow">
              <view class="h3 truncate">{{v.title}}</view>
              <view class="dim truncate">{{v.host}} 邀我 · {{when(v.date)}} {{v.time}}</view>
            </view>
            <text :class="v.status==='pending'?'dim':'link'">{{v.status==='pending'?'等确认':v.stage==='done'?'看回忆':'看小聚'}}</text>
            <image class="tiny" :src="icon('right')"/>
          </button>
        </view>
      </template>
    </Calendar>
    <button v-if="!k.id" class="link mt" @tap="nav('home')">回到首页</button>
  </PageShell>
</template>

<style>
.visit-list { margin:18px 0 24px; }
.visit-list .row { gap:9px; padding:13px 0; }
.visit-list .thumb { width:54px; height:54px; border-radius:12px; }
.visit-list .dim,.visit-list .link { font-size:13px; }
.visit-list .h3 { margin-bottom:4px; }
</style>
