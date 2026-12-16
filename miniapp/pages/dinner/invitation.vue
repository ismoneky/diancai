<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { usePage } from '@/composables/usePage'
import { previewMode, k, e, me, visit, doIt, copyInvite, scopes, answers, member, art, icon, manages, shareParams, confirm, refresh } from '@/stores'
import { computed } from 'vue'
import { go, returnToDinner } from '@/utils/navigation'
import MeetingFacts from '@/components/MeetingFacts.vue'
import GuestRequests from '@/components/GuestRequests.vue'
import { meetingInfo } from '@/utils/meeting'

defineOptions({ inheritAttrs:false })

const guestNames = computed(() => e.value?.invited.map(u => member(u).name).join('、'))
function seeMenu() { returnToDinner(k.value.id, e.value.id) }
async function answer(value) {
  if(e.value.answers[me.value.id]==='yes' && value!=='yes' && !await confirm('更改回应？','你认领的菜将让出，点菜记录保留。'))return
  if (await doIt('respond', { answer:value }, '已回复')) seeMenu()
}

const { page, reload, top } = usePage('invitation')

onShareAppMessage(() => shareParams('invitation'))
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload" title="邀你入席">
    <template #right><button v-if="!previewMode && e?.host===me.id && e.stage!=='done'" class="text-action" @tap="refresh">刷新</button></template>
    <view v-if="e">
      <view class="invitation" :class="{'open-letter':!e.answers[me.id] && e.stage!=='done'}">
        <image :src="art(e.theme)" class="invitation-art" mode="aspectFill"/>
        <view class="invitation-body">
          <view class="dim">{{member(e.host).name}} 敬邀 · {{scopes[e.scope]}}</view>
          <view class="h2 serif">{{e.title}}</view>
          <view class="letter">{{meetingInfo(e.message).message}}</view>
          <MeetingFacts :meal="e"/>
        </view>
      </view>
      <view v-if="!previewMode && e.scope==='private' && manages && e.invited.length" class="dim mt">已邀请 {{guestNames}}</view>
      <GuestRequests/>
      <view v-if="!previewMode && e.guestPass && !e.requests?.length" class="dim mt">分享请柬给朋友。等你确认后，他们就能来做客，不会加入厨房。</view>
      <view v-if="k.guest" class="dim mt">这次小聚在「小聚」里，散席后也能回来看照片。</view>
      <view v-if="me.id!==e.host && e.stage!=='done'" class="line gap-xs mt">
        <button v-for="(label,key) in answers" :key="key" class="grow compact" :class="(e.answers[me.id]||'yes')===key?'primary':'quiet'" @tap="answer(key)">{{key==='yes'&&!e.answers[me.id]?'欣然赴约':label}}</button>
      </view>
      <button class="full mt" :class="e.answers[me.id] || e.stage==='done'?'primary':'secondary'" @tap="seeMenu">看菜单</button>
    </view>
    <template #foot>
      <view v-if="e && !k.guest && e.stage!=='done'" class="line gap">
        <button v-if="manages && e.stage!=='done'" class="quiet" @tap="visit('create')">修改</button>
        <!-- #ifdef H5 -->
        <button class="quiet grow" @tap="copyInvite('invitation',true)">复制文字</button>
        <button class="secondary grow" @tap="copyInvite('invitation')">复制链接</button>
        <!-- #endif -->
        <!-- #ifdef MP-WEIXIN -->
        <button v-if="previewMode" class="secondary grow" @tap="go('card',{ draft:1 })">
          <image class="small" :src="icon('share')"/>分享请柬
        </button>
        <button v-else class="secondary grow" open-type="share"><image class="small" :src="icon('share')"/>分享请柬</button>
        <!-- #endif -->
      </view>
    </template>
  </PageShell>
</template>
