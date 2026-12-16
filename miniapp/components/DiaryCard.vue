<script setup>
import {computed,ref,watch} from 'vue'
import {usePhotos} from '@/composables/usePhotos'
import {art,face,icon,k,me,family,recordMeal,visit,showMeal,s} from '@/stores'

const props=defineProps({row:Object,reverse:Boolean})
const opened=ref(false)
const {photos,pending,error,reset,load,recover,preview}=usePhotos(()=>props.row.meal
  ? {op:'photos',meal:props.row.id} : {op:'diaryPage',ids:[props.row.id]})
const album=computed(()=>Object.values(photos.value))
const cover=computed(()=>album.value[0] || (props.row.meal ? art(props.row.theme) : ''))
const extras=computed(()=>album.value.slice(1,3))

// 日记先加载封面。只有点开多人留念的小聚，才按原来的小聚权限读取其他照片。
watch([()=>k.value.id,()=>me.value.id,()=>props.row.picture,()=>props.row.memoryCount,()=>s.offline],()=>{
  opened.value=false
  reset(props.row.picture && !s.offline ? {[props.row.id]:props.row.picture} : {})
},{immediate:true})
function toggle() {
  opened.value=!opened.value
  if (opened.value && props.row.meal && props.row.picture && props.row.memoryCount>1 && album.value.length<2) load()
}
</script>

<template>
  <view class="diary-moment" :class="{'print-open':opened,'print-reverse':reverse,'note-only':!cover}">
    <view class="moment-time line">
      <text>{{row.time}}</text>
      <view v-if="row.place" class="moment-place line grow">
        <image class="tiny" :src="icon('pin')"/><text :class="{truncate:cover&&!opened}">{{row.place}}</text>
      </view>
      <button v-if="cover" class="print-toggle line" :aria-expanded="opened" @tap="toggle">
        {{opened?'收起':'展开'}}<image class="tiny" :src="icon('down')"/>
      </button>
    </view>
    <view v-if="cover" class="print-mount" :class="{'has-extras':extras.length>0,'has-pair':extras.length===1}">
      <view class="print-stack">
        <view v-if="!extras.length" class="print-paper print-backing" aria-hidden="true"/>
        <button v-for="(url,index) in extras" :key="url" class="print-paper print-extra"
          :class="{'print-last':index===1,'print-pair':extras.length===1}" :aria-hidden="!opened"
          :tabindex="opened?0:-1" :aria-label="'查看第'+(index+2)+'张照片'" @tap="preview(index+1)">
          <image mode="aspectFill" class="album-art" :src="url" @error="recover"/>
          <text v-if="index===1 && album.length>3" class="extra-count center">+{{album.length-3}}</text>
        </button>
        <button class="print-paper print-cover" :aria-expanded="opened" :aria-label="opened?'收起照片':'展开照片'" @tap="toggle">
          <image class="album-art" :src="cover" mode="aspectFill" @error="album.length && recover()"/>
          <view class="print-tape" aria-hidden="true"/>
        </button>
        <button v-if="opened && album.length" class="print-zoom center" aria-label="查看大图" @tap="preview(0)">
          <image class="small white-ico" :src="icon('expand')"/>
        </button>
      </view>
    </view>
    <view v-if="row.picture && row.photoBy" class="dim">照片 · {{row.photoBy}}</view>
    <view v-if="opened && pending" class="dim">正在取照片…</view>
    <button v-if="error" class="text-action" @tap="load">重新加载照片</button>
    <button v-if="row.meal" class="full h3 spread memory-title" @tap="showMeal(row.id,'memory')">
      {{row.title}}<image class="tiny" :src="icon('right')"/>
    </button>
    <view v-if="row.entry?.text" class="diary-words" :class="{'meal-note':row.meal}">{{row.entry.text}}</view>
    <view class="moment-fold" :aria-hidden="!!cover && !opened">
      <view class="fold-inner">
        <view class="diary-info">
          <view v-if="row.companions" class="line gap-xs"><image class="small" :src="icon('people')"/>{{row.companions}}</view>
          <view v-if="row.dishes" class="line gap-xs"><image class="small" :src="icon('bowl')"/>{{row.dishes}}</view>
        </view>
      </view>
    </view>
    <view class="spread by-whom">
      <view class="line gap-xs dim grow">
        <image class="avatar" :src="face(row.avatar)"/>
        <text class="truncate">{{row.byline}}</text>
      </view>
      <view v-if="row.meal" class="line gap">
        <button class="text-action" @tap="showMeal(row.id)">看菜单</button>
        <button v-if="family && row.stage==='done'" class="link" @tap="visit('create',{meal:row.id,again:1})">再约一次</button>
      </view>
      <button v-else-if="me.id===row.entry?.author" class="text-action" @tap="recordMeal('home',{entry:row.entry,picture:album[0]})">修改</button>
    </view>
  </view>
</template>
