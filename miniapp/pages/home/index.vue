<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app'
import { computed } from 'vue'
import PageShell from '@/components/PageShell.vue'
import { usePage } from '@/composables/usePage'
import { k, me, family, reminder, shareParams, recordMeal, visit, icon, previewMode, open } from '@/stores'
import { nextForDiary } from '@/utils/diary'
import MealRow from '@/components/MealRow.vue'
import Calendar from '@/components/Calendar.vue'
import InviteReminder from '@/components/InviteReminder.vue'

defineOptions({ inheritAttrs:false })

const { page, reload, top } = usePage('home')
const nextMeal=computed(()=>nextForDiary(k.value.events,me.value.id,page.today))
const empty=computed(()=>!k.value.diary?.length && !k.value.events.some(m=>m.stage==='done'||m.memoryCount))

onShareAppMessage(() => shareParams('home'))
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload">
    <InviteReminder v-if="reminder.prompt==='home'"/>
    <view v-if="empty && !nextMeal" class="front-page">
      <view class="front-art">
        <image src="/static/art/feast.jpg" mode="aspectFill"/>
      </view>
      <view class="front-copy">
        <view class="prologue brush">
          <view>有的人天天见，</view>
          <view>有的人好久才凑齐一桌。</view>
          <view>都想记下来。</view>
        </view>
        <view class="purpose">一张照片或一句话，就是一页餐桌日记。</view>
        <view class="front-actions">
          <view class="front-action">
            <button class="primary first-record" @tap="recordMeal('home')">
              <image class="ico white-ico" :src="icon('plus')"/>记下这次
            </button>
            <view class="dim">也可以用老照片</view>
          </view>
          <view v-if="family" class="front-action">
            <button class="secondary" @tap="visit('create')">
              <image class="ico" :src="icon('letter')"/>发起小聚
            </button>
            <view class="dim">写张请柬约大家</view>
          </view>
        </view>
        <button v-if="!previewMode && me.needsProfile" class="link join-code" @tap="open('join')">我有厨房邀请码</button>
      </view>
    </view>
    <template v-else>
      <view class="hero diary-hero">
        <image class="hero-art" src="/static/art/feast.jpg" mode="aspectFill"/>
        <view class="hero-fade"/>
        <view class="hero-content">
          <view class="slogan brush">四时有味，</view>
          <view class="slogan brush second">三餐有约<text class="seal">食</text></view>
          <button v-if="family" class="primary start" @tap="visit('create')">
            <image class="ico white-ico" :src="icon('letter')"/>发起小聚
          </button>
        </view>
      </view>
      <view v-if="nextMeal" class="next-meal">
        <view class="h2">下次小聚</view>
        <MealRow :meal="nextMeal" featured/>
      </view>
      <Calendar :key="k.id+page.today" past />
    </template>
  </PageShell>
</template>

<style>
.front-copy .join-code { margin:14px auto 0; color:var(--soft-ink); font-size:14px; }
</style>
