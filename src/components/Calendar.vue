<script setup>
import { computed, ref } from 'vue'
import { s,k,me,family,nowDate,pad,sorted,open,nav,refresh,showMeal,icon,art,fullDate,when,scopes } from '../store'
import Faces from './Faces.vue'

const props = defineProps({ past:Boolean })
const today=nowDate()
const month=ref((s.filter || today).slice(0,7))
const expanded=ref(false)
const visibleMeals = computed(()=>sorted(k.value.events.filter(x=>props.past ? x.stage==='done' : x.stage!=='done')))
const meals=computed(()=>{
  if (s.filter) return sorted(k.value.events.filter(x=>x.date===s.filter))
  return props.past ? [...visibleMeals.value].reverse() : visibleMeals.value
})
const counts = computed(()=>{
  const records=visibleMeals.value.filter(t=>t.people.includes(me.value.id))
  return [records.length, new Set(records.flatMap(t=>t.menu.map(m=>m.name))).size,
    records.reduce((sum,t)=>sum+t.menu.filter(d=>d.cook===me.value.id).length,0)]
})
const days = computed(()=>{
  const first = new Date(month.value+'-01T12:00:00')
  const start = (first.getDay()+6)%7
  const size = new Date(first.getFullYear(),first.getMonth()+1,0).getDate()
  const dates = new Set(k.value.events.map(m=>m.date))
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
  s.filter=''
}
function filter(date) {
  s.filter=s.filter===date?'':date
  month.value=date.slice(0,7)
  expanded.value=false
}
function intent() {
  if (family.value) open('plan',{date:s.filter || today})
  else open('wish')
}
const title = computed(()=> s.filter ? fullDate(s.filter) : props.past ? '一起吃过的饭' : '最近的约定')
</script>

<template>
  <view v-if="!past" class="hero">
    <image class="hero-art" :src="art('feast')" mode="aspectFill"/>
    <view class="hero-fade"/>
    <view class="hero-content">
      <view class="slogan brush">四时有味，</view>
      <view class="slogan brush second">三餐有约<text class="seal">食</text></view>
      <button class="primary start" @tap="intent"><image class="ico white-ico" :src="icon('plus')" />{{ family ? '约一顿饭' : '许个愿' }}</button>
    </view>
  </view>
  <view v-else class="spread title-row wrap">
    <view><view class="h1">餐桌回忆</view><view class="dim">一起吃饭的日子，都留在这里。</view></view>
    <view class="line stats">
      <view v-for="(label,i) in ['一起吃饭','尝过的菜','我的掌勺']" :key="label">
        <text>{{ counts[i] }}</text>{{ label }}
      </view>
    </view>
  </view>

  <view class="layout">
    <view class="spread agenda-head">
      <view class="h2">{{ title }}</view>
      <view class="line gap">
        <button v-if="s.filter" class="link" @tap="s.filter=''">查看全部</button>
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
            chosen:s.filter===d.date,today:today===d.date}" @tap="filter(d.date)">
            <text>{{ d.n }}</text><view v-if="d.has" class="dot" />
          </button>
        </view>
      </view>
      <view class="sidebar-box desktop">
        <button class="spread full" @tap="nav('wishes')"><view class="h3">许愿池</view><image class="tiny" :src="icon('right')"/></button>
        <button v-for="w in k.wishes.slice(0,3)" :key="w.id" class="spread wish-mini full" @tap="nav('wishes')">
          <text class="truncate">{{ w.name }}</text><text class="dim">{{ w.fans.length }} 人想吃</text>
        </button>
        <button v-if="!k.wishes.length" class="link mt" @tap="open('wish')">许下第一个愿望</button>
      </view>
    </view>

    <view class="meal-list">
      <view v-if="!meals.length" class="empty">
        <image class="large-icon" :src="icon('letter')"/>
        <view>{{ s.filter ? '这天还没有约定' : past ? '吃完第一顿饭，来这里留张照片吧' : '等一封一起吃饭的邀请' }}</view>
        <button v-if="!past && family && s.filter" class="link" @tap="intent">约这天吃饭</button>
        <button v-else-if="!past && family && Object.keys(k.members).length===1" class="link" @tap="open('members')">邀请家人和好友加入厨房</button>
        <button v-else class="link" @tap="refresh">刷新列表</button>
      </view>
      <button v-for="m in meals" :key="m.id" class="event-row line full" @tap="showMeal(m.id,m.stage==='done'?'memory':'menu')">
        <image class="cover" mode="aspectFill" :src="art(m.theme)" />
        <view class="grow">
          <view class="spread event-title">
            <text class="h3 truncate">{{ m.title }}</text>
            <text v-if="!m.answers[me.id] && m.stage!=='done'" class="pending">待回应</text>
            <text v-else-if="m.answers[me.id]==='maybe' && m.stage!=='done'" class="pending">待定</text>
            <text v-else-if="m.answers[me.id]==='no'" class="dim">已婉拒</text>
          </view>
          <view class="meta line">
            <text>{{ when(m.date) }} {{ m.time }}</text>
            <text class="scope">{{ scopes[m.scope] }}</text>
            <text v-if="m.place && m.place!==k.name" class="place truncate">{{ m.place }}</text>
          </view>
          <view class="line byline">
            <Faces :ids="m.people" />
            <text class="dim">{{ m.people.length }} 人{{ m.stage==='done' ? '相聚' : '赴约' }} · {{ m.total }} 道菜</text>
          </view>
        </view>
        <image :src="icon('right')" class="small arrow-icon"/>
      </button>
    </view>
  </view>
</template>
