<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { usePage } from '@/composables/usePage'
import { k, me, family, member, open, doIt, confirm, icon, sorted, shareParams } from '@/stores'
import { computed } from 'vue'
import Faces from '@/components/Faces.vue'
import WantButton from '@/components/WantButton.vue'

defineOptions({ inheritAttrs:false })

const wishes=computed(()=>[...k.value.wishes].sort((a,b)=>b.fans.length-a.fans.length))
const meals=computed(()=>sorted(k.value.events.filter(x=>x.stage==='open' && x.people.includes(me.value.id))))
async function remove(w){
  if (await confirm('从许愿池移除「'+w.name+'」？')) doIt('deleteWish',{item:w.id})
}
function choose(w){open('pickMeal',{wish:w,meals:meals.value})}

const { page, reload, top } = usePage('wishes')

onShareAppMessage(() => shareParams('wishes'))
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload" title="许愿池" fallback="kitchen">
    <view class="spread wrap title-row">
      <view class="grow"><view class="h1">念念不忘</view><view class="dim">留给下次相聚。</view></view>
      <button class="primary" @tap="open('wish')"><image class="ico white-ico" :src="icon('heart')"/>许个愿</button>
    </view>
    <view v-if="!wishes.length" class="empty">
      <image class="large-icon" :src="icon('heart')"/>还没有人许愿，想吃点什么？
    </view>
    <view class="wish-grid">
      <view v-for="w in wishes" :key="w.id" class="wish-card">
        <view class="spread">
          <view class="h3">{{w.name}}</view>
          <button v-if="family || w.author===me.id" class="text-action" @tap="remove(w)">移除</button>
        </view>
        <view class="dim mt">{{member(w.author).name}}{{w.note?' · '+w.note:' 许的愿'}}</view>
        <view class="line gap mt wrap">
          <view class="line gap-xs grow"><Faces :ids="w.fans"/><text class="dim">{{w.fans.length}} 人想吃</text></view>
          <WantButton :name="w.name" :active="w.fans.includes(me.id)" @toggle="doIt('followWish',{item:w.id})"/>
          <button v-if="meals.length" class="link" @tap="choose(w)">点菜</button>
        </view>
      </view>
    </view>
  </PageShell>
</template>
