<script setup>
import PageShell from '@/components/PageShell.vue'
import { s, k, e, me, owner, family, joining, open, visit, doIt, confirm, photo, icon, member, dishByline, wantRecipe, openMeals } from '@/stores'
import { computed, ref } from 'vue'
import { useRecipe } from '@/composables/useRecipe'
import { back } from '@/utils/navigation'
import OrderOptions from '@/components/OrderOptions.vue'
import Sheet from '@/components/Sheet.vue'
import WantButton from '@/components/WantButton.vue'

defineOptions({ inheritAttrs:false })

const { page, reload, top, r, order, dish, adding, other, steps, ingredients, source, add } = useRecipe('recipe')
const recipeOpen = ref(false)
const kitchenName = computed(() => other.value
  ? s.rooms.find(room => room.id === page.query.from)?.name
  : k.value.name)
const editable = computed(() => dish.value
  ? e.value?.stage !== 'done' && (owner.value || r.value?.author === me.value.id)
  : family.value)
const collectable = computed(() => dish.value && owner.value && r.value?.shareable && !r.value.collected)
const removable = computed(() => dish.value
  ? e.value?.stage === 'open' && (family.value || (r.value?.author === me.value.id && r.value.fans.every(uid => uid === me.value.id)))
  : family.value)
function show(name) {
  recipeOpen.value = false
  visit(name, dish.value ? { dish:r.value.id } : { recipe:r.value.id })
}
function collect() {
  recipeOpen.value = false
  open('collect', { d:r.value })
}
async function remove() {
  const {id,rev}=r.value
  const hint = dish.value ? '采购单会同步更新。' : '已点这道菜的小聚会保留原做法。'
  if (!await confirm('移除这道菜？', hint, '移除')) return
  const ok = dish.value ? await doIt('removeDish', { dish:id }) : await doIt('deleteRecipe', { recipeId:id,rev })
  if (ok) back(dish.value ? 'home' : 'kitchen')
}
</script>

<template>
  <page-meta :page-style="top || recipeOpen ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload" :title="adding?'点菜':'菜品详情'" :fallback="dish || adding?'home':'kitchen'">
    <view v-if="r">
      <image v-if="r.image" class="recipe-art" :class="{ 'ordering-art':adding }" :src="photo(r.image)" mode="aspectFill"/>
      <view class="spread">
        <view class="h1 grow">{{r.name}}</view>
        <text v-if="r.category" class="tag">{{r.category}}</text>
      </view>
      <view v-if="dish" class="spread dish-info">
        <view class="grow dim">
          <view>{{dishByline(r)}}</view>
          <view v-if="r.cook">{{member(r.cook).name}}掌勺</view>
        </view>
        <WantButton v-if="r.selected && joining && e.stage==='open'" :name="r.name"
          :active="r.fans.includes(me.id)" @toggle="doIt('fan',{dish:r.id})"/>
      </view>
      <view v-else-if="kitchenName" class="dish-info line gap-xs dim">
        <image class="small" :src="icon('wok')"/>{{kitchenName}}
      </view>
      <view v-if="r.preference" class="hint mt">口味 · {{r.preference}}</view>
      <OrderOptions v-if="adding" :order="order" :other="other"/>

      <Sheet v-if="recipeOpen" :title="r.name" @close="recipeOpen=false">
        <view class="spread">
          <text class="h3">用料</text>
          <view v-if="r.minutes" class="dim line gap-xs"><image class="small" :src="icon('clock')"/>{{r.minutes}} 分钟</view>
        </view>
        <view class="line wrap gap-xs mt">
          <text v-for="(v,i) in ingredients" :key="i" class="ingredient">{{v}}</text>
          <text v-if="!ingredients.length" class="dim">还没写用料</text>
        </view>
        <view class="h3 mt">做法</view>
        <view v-for="(v,i) in steps" :key="i" class="step line gap">
          <text class="badge center">{{i+1}}</text><text class="grow">{{v}}</text>
        </view>
        <view v-if="!steps.length" class="dim mt">做法待补充</view>
        <view class="hint mt" v-if="r.note">{{r.note}}</view>
        <view v-if="r.from || r.credit" class="dim mt">来自 {{r.from || r.credit}}</view>
        <button v-if="r.source" class="link mt" @tap="source">{{r.source}} · 复制链接</button>
        <template v-if="!adding">
          <view v-if="dish && !r.shareable" class="dim mt">带菜人未开放收录</view>
          <view v-if="dish && r.collected" class="dim mt">已收进厨房</view>
          <view v-if="removable || collectable" class="spread mt wrap">
            <button class="link" v-if="collectable" @tap="collect">收进厨房</button>
            <button class="text-action danger" v-if="removable" @tap="remove">移除</button>
          </view>
        </template>
        <template #foot>
          <view v-if="!adding && (editable || steps.length)" class="line gap">
            <button v-if="editable" class="quiet grow" @tap="show('edit')">编辑</button>
            <button v-if="steps.length" class="primary grow" @tap="show('cooking')">做菜</button>
          </view>
          <button v-else class="secondary full" @tap="recipeOpen=false">{{adding?'继续点菜':'收起'}}</button>
        </template>
      </Sheet>
    </view>
    <template #foot>
      <view v-if="r" class="line gap">
        <button class="quiet" :class="{grow:dish}" aria-haspopup="dialog" @tap="recipeOpen=true">
          <image class="small" :src="icon('book')"/>查看菜谱
        </button>
        <button v-if="adding" class="primary grow" :disabled="s.busy" @tap="add">加菜</button>
        <button v-else-if="!dish" class="primary grow" @tap="wantRecipe(r)">
          <image class="ico white-ico" :src="icon(openMeals.length?'heart':'star')"/>{{openMeals.length?'想吃':'许愿'}}
        </button>
      </view>
    </template>
  </PageShell>
</template>
