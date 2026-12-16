<script setup>
import { computed, ref, watch } from 'vue'
import { previewMode, k,me,family,nowDate,pad,open,visit,refresh,icon,fullDate,recordMeal,journalUpdate,recordedDay } from '@/stores'
import MealRow from './MealRow.vue'
import MemoryBook from './MemoryBook.vue'
import {agenda} from '@/utils/meeting'
import {journalOf} from '@/utils/diary'

const props = defineProps({ past:Boolean,hasVisits:Boolean })
const today=nowDate()
const selected = ref('')
const month=ref(today.slice(0,7))
const expanded=ref(false)
const schedule=computed(()=>props.past ? journalOf(k.value.events,k.value.diary,selected.value)
  : agenda(k.value.events,me.value.id,today,false,selected.value))
watch(journalUpdate,()=>{
  if (!props.past) return
  // 补记后直接翻到那一天，早于第一页的照片也能马上看见。
  selected.value=recordedDay.value && recordedDay.value<today ? recordedDay.value : ''
  month.value=(selected.value || today).slice(0,7)
  recordedDay.value=''
  expanded.value=false
},{immediate:true})
const meals=computed(()=>schedule.value.meals)
const featured=computed(()=>schedule.value.featured)
const restTitle=computed(()=>featured.value && meals.value.every(m=>m.date+m.time>=featured.value.date+featured.value.time)?'之后的约定':'其他约定')
const days = computed(()=>{
  const first = new Date(month.value+'-01T12:00:00')
  const start = (first.getDay()+6)%7
  const size = new Date(first.getFullYear(),first.getMonth()+1,0).getDate()
  const dates = schedule.value.dates
  return Array.from({length: Math.ceil((start+size)/7)*7},(_,i)=>{
    const d = new Date(first)
    d.setDate(i-start+1)
    const date=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
    return { date, n:d.getDate(), other:date.slice(0,7)!==month.value, has:dates.has(date) }
  })
})
function shift(n) {
  const d=new Date(month.value+'-01T12:00:00')
  d.setMonth(d.getMonth()+n)
  month.value=d.getFullYear()+'-'+pad(d.getMonth()+1)
  selected.value=''
}
function filter(date) {
  selected.value=selected.value===date?'':date
  month.value=date.slice(0,7)
  expanded.value=false
}
function intent() {
  if (props.past) recordMeal('home',{date:selected.value || today})
  else if (family.value) visit('create',{date:selected.value || today})
  else open('wish')
}
const title = computed(()=> selected.value ? fullDate(selected.value) : props.past ? '日记' : featured.value ? '下次小聚' : '最近的约定')
</script>

<template>
  <view v-if="!past" class="spread title-row">
    <view class="h1">小聚</view>
    <button v-if="k.id" class="primary" @tap="intent"><image class="ico white-ico" :src="icon('plus')" />{{ family ? '发起小聚' : '许个愿' }}</button>
  </view>
  <slot name="visits"/>
  <view class="layout calendar-first" v-if="!hasVisits || meals.length || featured || selected">
    <view class="spread agenda-head">
      <view class="h2">{{ title }}</view>
      <view class="line gap-xs calendar-controls">
        <button v-if="selected" class="link" @tap="selected=''">查看全部</button>
        <button v-else class="text-action desktop line gap-xs" @tap="refresh"><image class="small" :src="icon('refresh')"/>刷新</button>
        <button class="calendar-toggle line" :class="{active:expanded}" :aria-expanded="expanded" @tap="expanded=!expanded">
          <image class="ico" :src="icon('calendar')"/>{{ expanded?'收起':'日历' }}
        </button>
      </view>
    </view>
    <view class="aside" :class="{expanded}">
      <view class="calendar">
        <view class="spread cal-top">
          <view class="h3 month">{{ month.slice(0,4) }}年{{ Number(month.slice(5)) }}月</view>
          <view class="line gap-xs">
            <button class="cal-arrow mobile center" @tap="refresh" aria-label="刷新日历"><image class="small" :src="icon('refresh')"/></button>
            <button class="link cal-today center" @tap="filter(today)">今天</button>
            <button class="cal-arrow center" @tap="shift(-1)" aria-label="上个月"><image class="small" :src="icon('left')"/></button>
            <button class="cal-arrow center" @tap="shift(1)" aria-label="下个月"><image class="small" :src="icon('right')"/></button>
          </view>
        </view>
        <view class="week">
          <text v-for="w in ['一','二','三','四','五','六','日']" :key="w" class="weekday">{{ w }}</text>
          <button v-for="d in days" :key="d.date" class="day center" :class="{other:d.other,
            chosen:selected===d.date,today:today===d.date}" @tap="filter(d.date)">
            <text>{{ d.n }}</text><view v-if="d.has" class="dot" />
          </button>
        </view>
      </view>
      <view v-if="!past" class="sidebar-box desktop">
        <button class="spread full" @tap="visit('wishes')"><view class="h3">许愿池</view><image class="tiny" :src="icon('right')"/></button>
        <button v-for="w in k.wishes.slice(0,3)" :key="w.id" class="spread wish-mini full" @tap="visit('wishes')">
          <text class="truncate">{{ w.name }}</text><text class="dim">{{ w.fans.length }} 人想吃</text>
        </button>
        <button v-if="!k.wishes.length" class="link mt" @tap="open('wish')">许个愿</button>
      </view>
    </view>

    <view class="meal-list">
      <MemoryBook v-if="past && meals.length" :key="selected" :meals="meals"/>
      <view v-if="!meals.length && !featured" class="empty">
        <image class="large-icon" :src="icon(past?'notebook':'letter')"/>
        <view>{{ past ? (selected?'这一天还空着':'从一张照片或一句话开始吧。') : (selected?'这天还没有约定':family?'写张请柬，约大家聚聚吧。':'等一封一起吃饭的邀请') }}</view>
        <button v-if="past && selected<=today" class="link" @tap="intent">{{selected && selected<today?'补记这一天':'记下这次'}}</button>
        <button v-else-if="!past && family && selected" class="link" @tap="intent">约这天</button>
        <button v-else-if="!previewMode && !past && family && Object.keys(k.members).length===1" class="link" @tap="visit('members')">邀请亲友</button>
        <button v-else-if="!past && !family" class="link" @tap="refresh">刷新</button>
      </view>
      <template v-if="!past">
        <MealRow v-if="featured" :meal="featured" featured/>
        <view v-if="featured && meals.length" class="h3 more-dates">{{restTitle}}</view>
        <MealRow v-for="m in meals" :key="m.id" :meal="m"/>
        <button v-if="family && selected && meals.length" class="link mt" @tap="intent">约这天</button>
      </template>
    </view>
  </view>
</template>
