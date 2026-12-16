<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { usePage } from '@/composables/usePage'
import { k, e, me, joining, manages, open, doIt, member, icon, shareParams } from '@/stores'
import { computed, ref } from 'vue'

defineOptions({ inheritAttrs:false })

const summary=computed(()=>k.value.events.find(t=>t.id===e.value?.id))
const participants=computed(()=>summary.value?.people || [])
const attending=computed(()=>participants.value.map(member))
const done=computed(()=>e.value.stage==='done')
const mine=ref(false)
const items=computed(()=>e.value.list.filter(t=>!mine.value || t.owner===me.value.id))
const bought=computed(()=>items.value.filter(t=>t.done).length)
const canBuy=computed(()=>joining.value && !done.value)
const buyerNames=computed(()=>attending.value.map(m=>m.name))
function purchase(item,index) {doIt('purchase',{key:item.key,owner:participants.value[index]})}
function removable(item) {
  return canBuy.value && item.extra && (manages.value || e.value.extra.find(t=>t.id===item.extra)?.author===me.value.id)
}

const { page, reload, top } = usePage('shopping')

onShareAppMessage(() => shareParams('shopping'))
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload" title="采购单">
    <view v-if="e && summary">
      <view class="spread section-head">
        <view class="h2">{{mine?'我已备':'已备'}} {{bought}} / {{items.length}}</view>
        <button v-if="canBuy" class="primary compact" @tap="open('addItem')">添加</button>
      </view>
      <view class="spread mb">
        <text class="dim grow">相同食材按负责人和单位合并，改量后请核对。</text>
        <button class="link" @tap="mine=!mine">{{mine?'全部':'只看我的'}}</button>
      </view>
      <view>
        <view v-for="item in items" :key="item.key" class="spread row">
          <button class="line grow gap" @tap="canBuy && doIt('purchase',{key:item.key,done:!item.done})">
            <view class="box center" :class="{on:item.done}">{{item.done?'✓':''}}</view>
            <view class="grow" :class="{strike:item.done}">
              <view>{{item.name}} {{item.amount || ''}}{{item.unit}}</view>
              <view class="dim">{{item.dishes.join('、') || '额外补充'}}</view>
            </view>
          </button>
          <picker :disabled="!canBuy" :range="buyerNames" :value="participants.indexOf(item.owner)" @change="purchase(item,$event.detail.value)">
            <view class="link line gap-xs">{{member(item.owner).name}}<image v-if="canBuy" class="tiny" :src="icon('down')"/></view>
          </picker>
          <button v-if="removable(item)" class="icon-action center" aria-label="移除采购项" @tap="doIt('removeItem',{item:item.extra})"><image class="small" :src="icon('close')"/></button>
        </view>
        <view v-if="!items.length" class="empty">{{mine?'暂无我的采购项':'补充菜谱用料后自动生成清单。'}}</view>
      </view>
    </view>
  </PageShell>
</template>
