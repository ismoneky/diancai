<script setup>
import PageShell from '@/components/PageShell.vue'
import InviteReminder from '@/components/InviteReminder.vue'
import { usePage } from '@/composables/usePage'
import { previewMode, s, k, roles, family, switchKitchen, open, visit, icon } from '@/stores'

defineOptions({ inheritAttrs:false })

const { page, reload, top } = usePage('settings')
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload" title="一方烟火" fallback="kitchen">
    <view class="dim">我的厨房和常去做客的地方</view>
    <button v-for="r in s.rooms" :key="r.id" class="row spread full" @tap="switchKitchen(r.id)">
      <image class="ico" :src="icon('home')"/><text class="grow truncate">{{r.name}}</text><text class="tag">{{roles[r.role]}}</text>
      <image class="ico" :src="icon(r.id===k.id?'check':'right')"/>
    </button>
    <button class="link line gap-xs mt" @tap="visit('members')"><image class="ico" :src="icon('people')"/>家人与好友</button>
    <button v-if="family" class="link mt" @tap="open('rename')">厨房改名</button>
    <InviteReminder v-if="!s.offline" settings/>
    <template #foot>
      <view class="line gap">
        <button v-if="!previewMode" class="secondary grow" @tap="open('join')">加入厨房</button>
        <button v-if="s.settings.allowCreate!==false" class="primary grow" @tap="open('newKitchen')">创建厨房</button>
      </view>
    </template>
  </PageShell>
</template>
