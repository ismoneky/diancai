<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { usePage } from '@/composables/usePage'
import { k, shareParams } from '@/stores'
import Calendar from '@/components/Calendar.vue'

defineOptions({ inheritAttrs:false })

const { page, reload, top } = usePage('past')

onShareAppMessage(() => shareParams('past'))
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload">
    <Calendar :key="k.id+page.today" past />
  </PageShell>
</template>
