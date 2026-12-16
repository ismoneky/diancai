<script setup>
import {computed,ref,watch,onUnmounted} from 'vue'
import {api,photoURL} from '@/api'
import {s,k,me,member,journalUpdate,photoRefresh} from '@/stores'
import DiaryCard from './DiaryCard.vue'

const props=defineProps({meals:Array})
const batch=6
const limit=ref(batch)
const entries=ref({})
const photos=ref({})
const failed=ref(false)
const loading=ref(false)
const visible=computed(()=>props.meals.slice(0,limit.value))
const pages=computed(()=>visible.value.map((m,i)=>{
  const entry=entries.value[m.id]
  const meal=!!m.stage
  const authorId=entry?.author || m.author || m.host
  const author=member(authorId,m)
  const photographer=entry?.photoAuthor
  return {
    id:m.id,meal,entry,picture:photos.value[m.id],sameDate:i>0 && visible.value[i-1].date===m.date,
    title:m.title,time:m.time,theme:m.theme,stage:m.stage,memoryCount:m.memoryCount,
    day:m.date.slice(8),week:'周'+'日一二三四五六'[new Date(m.date+'T12:00:00').getDay()],
    month:!i || visible.value[i-1].date.slice(0,7)!==m.date.slice(0,7)
      ? m.date.slice(0,4)+' 年 '+Number(m.date.slice(5,7))+' 月' : '',
    place:meal ? m.place : entry?.place,
    companions:meal ? m.people.length+' 人' : [entry?.companions,entry?.count && entry.count+' 人'].filter(Boolean).join(' · '),
    dishes:meal ? m.menu.slice(0,4).map(d=>d.name).join('、')+(m.menu.length>4?'…':'') : entry?.dishes,
    byline:authorId===me.value.id?'我':author.name,avatar:author.avatar,
    photoBy:photographer && photographer!==authorId ? (photographer===me.value.id?'我':member(photographer,m).name) : ''
  }
}))

// 正文与照片按页读取。切换厨房、日期或权限变化后，丢弃上一次的异步响应。
let version=0
onUnmounted(()=>{ version++ })
async function read(start=0) {
  const current=++version
  const room=k.value.id
  failed.value=false
  loading.value=false
  if (!start) {
    entries.value={}
    photos.value={}
  }
  if (s.offline) return
  loading.value=true
  try {
    for (let i=start;i<visible.value.length;i+=batch) {
      const ids=visible.value.slice(i,i+batch).filter(m=>!m.stage || m.memoryCount).map(m=>m.id)
      if (!ids.length) continue
      const result=await api({op:'diaryPage',room,ids})
      if (version!==current) return
      Object.assign(entries.value,result.entries)
      for (const [key,url] of Object.entries(result.photos)) photos.value[key]=photoURL(url)
    }
  } catch {
    if (current===version) failed.value=true
  } finally {
    if (current===version) loading.value=false
  }
}
watch(()=>[k.value.id,me.value.id,s.offline,journalUpdate.value,
  ...props.meals.map(m=>[m.id,m.rev,m.memoryCount,m.published,m.people?.includes(me.value.id)].join(':'))
].join('|'),()=>{ limit.value=batch; read() },{immediate:true})
watch(photoRefresh,()=>read())
function more(){
  const start=limit.value
  limit.value+=batch
  read(start)
}
</script>

<template>
  <view class="album">
    <view v-for="(m,i) in pages" :key="m.id" class="album-leaf">
      <view v-if="m.month" class="album-month">{{m.month}}</view>
      <view class="diary-row" :class="{'same-date':m.sameDate}">
        <view class="date-margin">
          <template v-if="!m.sameDate"><view>{{m.day}}</view><text>{{m.week}}</text></template>
        </view>
        <view class="diary-knot" aria-hidden="true"/>
        <view class="grow">
          <DiaryCard v-if="m.entry || (m.meal && (!m.memoryCount || !loading))" :row="m" :reverse="i%2===1"/>
          <view v-else class="dim">{{s.offline?'联网后查看':failed?'日记暂时打不开':'翻开日记…'}}</view>
        </view>
      </view>
    </view>
    <button v-if="failed" class="secondary full mt" @tap="read()">重新加载日记</button>
    <button v-else-if="meals.length>limit" class="secondary full mt" :disabled="loading" @tap="more">更早的回忆</button>
  </view>
</template>
