<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { usePage } from '@/composables/usePage'
import { previewMode, k, family, open, visit, icon, photo, shareParams } from '@/stores'
import { computed, ref, watch } from 'vue'

defineOptions({ inheritAttrs:false })

const q=ref('')
const category=ref('')
const categories=computed(()=>['',...new Set(k.value.recipes.map(r=>r.category||'其他'))])
watch(()=>k.value.id,()=>{category.value='';q.value=''})
watch(categories,list=>{if(!list.includes(category.value))category.value=''})
const recipes=computed(()=>k.value.recipes.filter(r=>{
  const label=r.category||'其他'
  return (!category.value||category.value===label) && (r.name+r.ingredients+label).includes(q.value.trim())
}))

const { page, reload, top } = usePage('kitchen')

onShareAppMessage(() => shareParams('kitchen'))
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload">
    <scroll-view class="kitchen-scroll" :scroll-y="!top" enhanced :show-scrollbar="false">
      <view class="cookbook">
        <view class="cookbook-tools">
          <view class="spread wrap title-row">
            <view class="grow">
              <!-- #ifndef MP-WEIXIN -->
              <view class="h1 truncate">{{k.name}}</view>
              <!-- #endif -->
              <button class="line gap-xs dim" @tap="visit('members')">
                <image class="small" :src="icon('people')"/>家人与好友 · {{Object.keys(k.members).length}} 人
                <image class="tiny" :src="icon('right')"/>
              </button>
            </view>
            <button class="secondary" v-if="family && !previewMode" @tap="visit('members')"><image class="ico" :src="icon('letter')"/>邀请好友</button>
          </view>
          <view class="spread wrap section-head">
            <view class="line"><text class="h2">私房食谱</text><text class="count">{{k.recipes.length}}</text></view>
            <view class="line gap">
              <button class="link line gap-xs" @tap="visit('today')"><image class="small" :src="icon('leaf')"/>今日吃什么</button>
              <button class="primary compact" v-if="family" @tap="visit('edit')"><image class="small white-ico" :src="icon('plus')"/>写菜谱</button>
            </view>
          </view>
          <view class="searchbar line gap"><image class="ico" :src="icon('search')"/><input class="grow" v-model="q" placeholder="搜菜名、食材或分类"/></view>
          <scroll-view v-if="categories.length>2" class="categories" scroll-x enhanced :show-scrollbar="false">
            <button v-for="item in categories" :key="item" class="chip" :class="{active:category===item}" @tap="category=item">{{item||'全部'}}</button>
          </scroll-view>
        </view>
        <view class="book-grid">
          <button v-for="r in recipes" :key="r.id" class="book-card" @tap="visit('recipe',{recipe:r.id})">
            <image :src="photo(r.image)" :mode="r.image?'aspectFill':'aspectFit'" :class="{noimg:!r.image}" class="book-photo"/>
            <view class="book-body">
              <view class="h3 truncate">{{r.name}}</view>
              <view class="dim truncate">{{r.minutes?r.minutes+' 分钟 · ':''}}{{r.credit?'来自 '+r.credit:r.source || (r.ingredients || '待补充做法').split('\n').join(' · ')}}</view>
            </view>
          </button>
        </view>
        <view v-if="!recipes.length" class="empty">
          <image class="large-icon" :src="icon('book')"/>{{q?'没找到这道菜':'还没有菜谱'}}
          <button class="link" @tap="open('wish')">许个愿</button>
        </view>
      </view>
    </scroll-view>
  </PageShell>
</template>
