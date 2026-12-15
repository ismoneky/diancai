<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { usePage } from '@/composables/usePage'
import { k, reminder, shareParams } from '@/stores'
import Calendar from '@/components/Calendar.vue'
import InviteReminder from '@/components/InviteReminder.vue'

defineOptions({ inheritAttrs:false })

const { page, reload, top } = usePage('home')

onShareAppMessage(() => shareParams('home'))
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload">
    <InviteReminder v-if="reminder.prompt==='home'"/>
    <Calendar :key="k.id+page.today" />
  </PageShell>
</template>
