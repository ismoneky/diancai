<script setup>
import { computed,ref } from 'vue'
import { s,k,me,top,family,member,open,doIt,confirm,icon,photo,sorted } from '../store'
import Faces from './Faces.vue'
const q=ref('')
const recipes=computed(()=>k.value.recipes.filter(r=>(r.name+r.ingredients).includes(q.value.trim())))
const wishes=computed(()=>[...k.value.wishes].sort((a,b)=>b.fans.length-a.fans.length))
const meals=computed(()=>sorted(k.value.events.filter(x=>x.stage==='open' && x.people.includes(me.value.id))))
async function remove(w){
  if (await confirm('从许愿池移除「'+w.name+'」？')) doIt('deleteWish',{item:w.id})
}
function choose(w){open('pickMeal',{wish:w,meals:meals.value})}
</script>

<template>
  <scroll-view v-if="s.tab==='kitchen'" class="kitchen-scroll" :scroll-y="!top" enhanced :show-scrollbar="false">
    <view class="cookbook">
      <view class="cookbook-tools">
        <view class="spread wrap title-row">
          <view class="grow">
            <view class="h1 truncate">{{k.name}}</view>
            <button class="line gap-xs dim" @tap="open('members')">
              <image class="small" :src="icon('people')"/>家人与好友 · {{Object.keys(k.members).length}} 人
              <image class="tiny" :src="icon('right')"/>
            </button>
          </view>
          <button class="secondary" v-if="family" @tap="open('members')"><image class="ico" :src="icon('letter')"/>邀请好友</button>
        </view>
        <view class="spread wrap section-head">
          <view class="line"><text class="h2">私房食谱</text><text class="count">{{k.recipes.length}}</text></view>
          <button v-if="family" class="primary compact" @tap="open('editRecipe')"><image class="small white-ico" :src="icon('plus')"/>写菜谱</button>
        </view>
        <view class="searchbar line gap"><image class="ico" :src="icon('search')"/><input class="grow" v-model="q" placeholder="按菜名或食材找菜谱"/></view>
      </view>
      <view class="book-grid">
        <button v-for="r in recipes" :key="r.id" class="book-card" @tap="open('recipe',{r})">
          <image :src="photo(r.image)" :mode="r.image?'aspectFill':'aspectFit'" :class="{noimg:!r.image}" class="book-photo"/>
          <view class="book-body">
            <view class="h3 truncate">{{r.name}}</view>
            <view class="dim truncate">{{r.minutes?r.minutes+' 分钟 · ':''}}{{r.credit?'来自 '+r.credit:r.source || (r.ingredients || '待补充做法').split('\n').join(' · ')}}</view>
          </view>
        </button>
      </view>
      <view v-if="!recipes.length" class="empty">
        <image class="large-icon" :src="icon('book')"/>{{q?'没找到这道菜，去许个愿吧':'还没有菜谱'}}
        <button class="link" @tap="open('wish')">许个愿</button>
      </view>
    </view>
  </scroll-view>
  <view v-else>
    <view class="spread wrap title-row">
      <view class="grow"><view class="h1">念念不忘</view><view class="dim">把想吃的菜留给下一次相聚。</view></view>
      <button class="primary" @tap="open('wish')"><image class="ico white-ico" :src="icon('heart')"/>许个愿</button>
    </view>
    <view v-if="!wishes.length" class="empty">
      <image class="large-icon" :src="icon('heart')"/>还没有人许愿，想吃点什么？
    </view>
    <view class="wish-grid">
      <view v-for="w in wishes" :key="w.id" class="wish-card">
        <view class="spread">
          <view class="h3">{{w.name}}</view>
          <button v-if="family || w.author===me.id" class="text-action" @tap="remove(w)">移除</button>
        </view>
        <view class="dim mt">{{member(w.author).name}}{{w.note?' 想说「'+w.note+'」':' 许下的愿望'}}</view>
        <view class="line gap mt"><Faces :ids="w.fans"/><text class="dim">{{w.fans.length}} 人想吃</text></view>
        <view class="line gap mt">
          <button class="compact" :class="w.fans.includes(me.id)?'secondary':'quiet'" @tap="doIt('followWish',{item:w.id})">
            <image class="small" :src="icon('heart')"/>{{w.fans.includes(me.id)?'已许愿':'我也想吃'}}
          </button>
          <button v-if="meals.length" class="link" @tap="choose(w)">点这道菜</button>
        </view>
      </view>
    </view>
  </view>
</template>
