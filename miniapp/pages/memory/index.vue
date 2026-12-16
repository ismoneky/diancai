<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { usePage } from '@/composables/usePage'
import { computed } from 'vue'
import { k, me, shareParams, member, visit, face, icon, roles, family, previewMode } from '@/stores'
import { memoriesOf } from '@/utils/meeting'
import { journalOf } from '@/utils/diary'

defineOptions({ inheritAttrs:false })

const { page, reload, top } = usePage('past')
const stats=computed(()=>memoriesOf(k.value.events,me.value.id))
const records=computed(()=>journalOf(k.value.events,k.value.diary).meals)

onShareAppMessage(() => shareParams('past'))
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload">
    <view class="our-kitchen">
      <view class="spread title-row">
        <view class="h1 truncate">{{k.name}}</view>
        <button class="text-action line" @tap="visit('settings')">管理厨房<image class="tiny" :src="icon('right')"/></button>
      </view>
      <view v-if="records.length" class="our-days">
        <view class="h3">我们的日记有 {{records.length}} 页了</view>
        <view class="dim">从 {{records[records.length-1].date}} 开始</view>
        <view v-if="stats.first" class="stats line">
          <view v-for="(label,i) in ['一起小聚','尝过的菜','我的掌勺']" :key="label"><text>{{stats.counts[i]}}</text>{{label}}</view>
        </view>
        <view v-if="stats.friend">和{{member(stats.friend[0]).name}}聚了 {{stats.friend[1]}} 次</view>
        <view v-if="stats.usual">最常上桌 · {{stats.usual[0]}}，吃过 {{stats.usual[1]}} 次</view>
        <view v-if="stats.favorite">我的拿手菜 · {{stats.favorite}}，{{stats.votes}} 人想吃</view>
      </view>
      <view class="spread section-head">
        <view class="h2">家人与好友</view>
        <button class="link" @tap="visit('members')">{{family && !previewMode?'邀请亲友':'查看成员'}}</button>
      </view>
      <button class="line full gap row" v-for="m in k.members" :key="m.id" @tap="visit('members')">
        <image class="avatar" :src="face(m.avatar)"/>
        <view class="grow truncate">{{m.name}}{{m.id===me.id?'（我）':''}}</view>
        <text class="dim">{{roles[m.role]}}</text>
      </button>
      <view class="dim mt" v-if="previewMode">体验版的日记和照片只保存在这台设备上。</view>
      <view class="dim mt" v-else>新成员加入后也能翻看之前的日记。小聚回忆按请柬范围分享。</view>
    </view>
  </PageShell>
</template>
