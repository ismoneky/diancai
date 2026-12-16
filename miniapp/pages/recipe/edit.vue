<script setup>
import PageShell from '@/components/PageShell.vue'
import { s, doIt } from '@/stores'
import { computed } from 'vue'
import { useRecipe } from '@/composables/useRecipe'
import { back } from '@/utils/navigation'
import OrderOptions from '@/components/OrderOptions.vue'

defineOptions({ inheritAttrs:false })

const { page, reload, top, form, order, dish, adding, source, add } = useRecipe('edit')
const title = computed(() => adding.value ? '加菜' : dish.value || form.id ? '编辑菜谱' : '写菜谱')
async function save() {
  if (adding.value) return add()
  const payload = { data:form, rev:form.rev }
  if (dish.value) payload.dish = form.id
  else payload.recipeId = form.id
  if (await doIt(dish.value ? 'editDish' : 'saveRecipe', payload, '已保存')) {
    back(dish.value ? 'home' : 'kitchen')
  }
}
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload" :title="title" :fallback="dish || adding ? 'home' : 'kitchen'">
    <view class="hint" v-if="dish || adding">这份做法不会自动同步到厨房。</view>
    <view class="line gap">
      <view class="grow"><view class="label">菜名</view>
        <input class="field" v-model="form.name" maxlength="32" placeholder="想吃的菜"/></view>
      <view style="width:95px"><view class="label">用时</view>
        <input class="field" v-model="form.minutes" maxlength="3" type="number" placeholder="分钟"/></view>
    </view>
    <template v-if="s.settings.categories && !dish && !adding">
      <view class="label">分类</view>
      <picker :range="s.settings.categories" @change="form.category=s.settings.categories[$event.detail.value]">
        <view class="field">{{form.category || '选择分类'}}</view>
      </picker>
    </template>
    <view class="label">用料 <text class="dim"> 每行一种，写明用量</text></view>
    <textarea class="field long" v-model="form.ingredients" maxlength="1800" placeholder="如 番茄 2个"/>
    <view class="label">做法 <text class="dim"> 每行一步，可后补</text></view>
    <textarea class="field longer" v-model="form.steps" maxlength="4000" placeholder="写下你熟悉的做法"/>
    <view class="label">小贴士</view>
    <textarea class="field" v-model="form.note" maxlength="500" placeholder="掌勺时要注意些什么？"/>
    <button v-if="form.source" class="link mt" @tap="source">{{form.source}} · 复制链接</button>
    <OrderOptions v-if="adding" :order="order"/>
    <template #foot>
      <button class="primary full" :disabled="s.busy" @tap="save">{{adding?'加菜':'保存'}}</button>
    </template>
  </PageShell>
</template>
