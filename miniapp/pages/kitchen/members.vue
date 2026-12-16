<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { usePage } from '@/composables/usePage'
import { previewMode, k, me, family, owner, roles, member, face, confirm, doIt, copyInvite, shareParams } from '@/stores'

defineOptions({ inheritAttrs:false })

async function changeRole(uid,role) {
  const name=member(uid).name
  if (await confirm(role==='remove'?'移除'+name+'？':'将'+name+'设为'+roles[role]+'？',
    role==='remove'?'对方将失去访问权，待办分工会解除，旧邀请码失效。过去的记录保留。':role==='family'?'家人能管理厨房菜谱、发起小聚、邀请新成员。':'对方将失去共同管理权限。'))
    await doIt('member',{uid,role})
}
async function rotate() {
  if (await confirm('更换邀请码？','之前的加入链接和邀请码会立即失效。')) await doIt('rotate',{},'已更换邀请码')
}

const { page, reload, top } = usePage('members')

onShareAppMessage(() => shareParams('members'))
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload" title="家人与好友" fallback="kitchen">
    <view class="dim">{{ k.name }} · 家人共同管理厨房，好友可以赴约点菜、许愿。</view>
    <view class="row spread wrap" v-for="m in k.members" :key="m.id">
      <image class="avatar" :src="face(m.avatar)"/>
      <view class="grow"><view>{{m.name}}</view><view class="dim">{{roles[m.role]}}</view></view>
      <template v-if="owner && m.id!==me.id">
        <button class="link" @tap="changeRole(m.id,m.role==='family'?'friend':'family')">{{m.role==='family'?'设为好友':'设为家人'}}</button>
        <button class="text-action danger" @tap="changeRole(m.id,'remove')">移除</button>
      </template>
    </view>
    <view v-if="previewMode" class="hint mt">体验版暂不支持邀请和同步。</view>
    <view v-else-if="family" class="hint mt">新成员加入后能翻看之前的餐桌日记。专属小聚仍只对受邀人开放。
      <button class="link mt" @tap="rotate">更换邀请码</button>
    </view>
    <template #foot>
      <view v-if="family && !previewMode" class="line gap">
        <!-- #ifdef MP-WEIXIN -->
        <button class="quiet" @tap="copyInvite('members')">复制邀请码</button>
        <button class="primary grow" open-type="share">邀请好友</button>
        <!-- #endif -->
        <!-- #ifdef H5 -->
        <button class="primary grow" @tap="copyInvite('members')">复制邀请链接</button>
        <!-- #endif -->
      </view>
    </template>
  </PageShell>
</template>
