<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { usePage } from '@/composables/usePage'
import { previewMode, k, e, me, visit, doIt, copyInvite, scopes, answers, member, art, icon, manages, shareParams, confirm } from '@/stores'
import { computed } from 'vue'
import { go, returnToDinner } from '@/utils/navigation'
import MeetingFacts from '@/components/MeetingFacts.vue'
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
      <view v-if="!previewMode && e.scope==='private' && manages" class="dim mt">仅限{{e.invited.length?guestNames:'发起人'}}查看。新朋友加入厨房后，可在「修改」中邀请。</view>
      <view v-if="me.id!==e.host && e.stage!=='done'" class="line gap-xs mt">
        <button v-for="(label,key) in answers" :key="key" class="grow compact" :class="(e.answers[me.id]||'yes')===key?'primary':'quiet'" @tap="answer(key)">{{key==='yes'&&!e.answers[me.id]?'欣然赴约':label}}</button>
      </view>
      <button class="full mt" :class="e.answers[me.id] || e.stage==='done'?'primary':'secondary'" @tap="seeMenu">看菜单</button>
    </view>
    <template #foot>
      <view v-if="e && (!previewMode || e.stage!=='done')" class="line gap">
        <button v-if="manages && e.stage!=='done'" class="quiet" @tap="visit('create')">修改</button>
        <!-- #ifdef H5 -->
        <button v-if="e.stage!=='done'" class="quiet grow" @tap="go('card',{draft:1})">文字请柬</button>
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
