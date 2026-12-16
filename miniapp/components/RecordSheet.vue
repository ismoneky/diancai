<script setup>
import {computed,reactive,ref} from 'vue'
import {choosePhoto,previewMode} from '@/api'
import {s,k,me,nowDate,icon,close,confirm,doIt,leaveDinner,nav,toast} from '@/stores'
import Sheet from './Sheet.vue'

const props=defineProps({data:Object})
const {entry,room,picture,from,date}=props.data
const today=nowDate()
const form=reactive({
  date:entry?.date || date || today,
  time:entry?.time || new Date(Date.now()+28800000).toISOString().slice(11,16),
  place:entry?.place || '',companions:entry?.companions || '',count:entry?.count || '',dishes:entry?.dishes || ''
})
const text=ref(entry?.text || '')
const preview=ref(picture || '')
let image=''
const writing=ref(!!entry)
const details=ref(!!(form.place || form.companions || form.count || form.dishes))
const busy=ref(false)
const typing=ref(false)
const linked=ref(null)
const choices=computed(()=>entry || form.date!==today ? [] :
  k.value.events.filter(m=>m.date===today && m.people.includes(me.value.id)))
const audience=computed(()=>{
  if (previewMode) return '仅存本机'
  if (linked.value) return linked.value.published?'受邀人可见':'仅赴约人可见'
  return Object.keys(k.value.members).length===1?'目前仅自己可见':'厨房成员可见'
})
const sources=[
  {id:'camera',icon:'camera',label:'拍张照'},
  {id:'album',icon:'photo',label:'从相册挑一张'},
  {id:'text',icon:'edit',label:'写一句话'}
]
async function choose(source) {
  if (busy.value) return
  if (source==='text') {
    writing.value=true
    typing.value=true
    return
  }
  busy.value=true
  try {
    const picked=await choosePhoto(source)
    if (!picked) return
    image=picked.image
    preview.value=picked.preview
    writing.value=true
    typing.value=false
  } catch (err) {
    toast(err.message || '无法打开照片')
  } finally { busy.value=false }
}
function removePhoto(){ image='';preview.value='' }
function dismiss(){ if(!busy.value) close() }
async function save() {
  if (busy.value || s.busy || (!text.value.trim() && !preview.value)) return
  if (room!==s.kitchen?.id) return toast('厨房已切换，请重新记录')
  busy.value=true
  try {
    const body={room,text:text.value,image}
    const ok=linked.value
      ? await doIt('remember',{...body,meal:linked.value.id})
      : await doIt('record',{...body,meal:'',data:form,item:entry?.id,rev:entry?.rev,removePhoto:!!picture && !preview.value})
    if (!ok) return
    close()
    leaveDinner()
    if (from!=='home') nav('home')
    else uni.pageScrollTo({scrollTop:0,duration:0})
  } finally { busy.value=false }
}
async function remove() {
  if (busy.value || s.busy || !await confirm('删除这篇日记？','删除后无法恢复。','删除')) return
  if (await doIt('deleteRecord',{room,meal:'',item:entry.id,rev:entry.rev},'已删除')) close()
}
</script>

<template>
  <Sheet :title="entry?'修改记录':'标记一下'" @close="dismiss">
    <template v-if="!writing">
      <view v-if="choices.length" class="today-options">
        <view class="dim">记到今天的小聚里</view>
        <button v-for="m in choices" :key="m.id" class="pair-meal line gap full" :class="{paired:linked?.id===m.id}"
          :aria-pressed="linked?.id===m.id" @tap="linked=linked?.id===m.id?null:m">
          <image class="ico" :src="icon('table')"/>
          <view class="grow truncate">{{m.time}} · {{m.title}}</view>
          <image v-if="linked?.id===m.id" class="ico" :src="icon('check')"/>
          <text v-else class="link">关联</text>
        </button>
      </view>
      <button v-for="option in sources" :key="option.id" class="source-row full line gap" @tap="choose(option.id)">
        <view class="source-icon center"><image class="ico" :src="icon(option.icon)"/></view>
        <text class="grow">{{option.label}}</text><image class="tiny" :src="icon('right')"/>
      </button>
    </template>
    <template v-else>
      <view v-if="linked" class="linked-meal mb">
        <view class="spread">
          <text class="h3 truncate">{{linked.title}}</text>
          <button class="text-action" @tap="linked=null">不关联</button>
        </view>
        <view class="dim">今天 {{linked.time}} · {{linked.place}} · {{linked.people.length}} 人 · {{linked.total}} 道菜</view>
      </view>
      <view v-if="preview" class="record-picture">
        <image class="full" :src="preview" mode="aspectFill"/>
        <button class="center close" aria-label="移除照片" @tap="removePhoto"><image class="small white-ico" :src="icon('close')"/></button>
      </view>
      <textarea class="record-text" v-model="text" :focus="typing" :maxlength="300" :cursor-spacing="22"
        placeholder="比如，聊着聊着，天就黑了。" @blur="typing=false"/>
      <view class="spread wrap record-tools">
        <view v-if="!preview" class="line gap">
          <button class="text-action line" aria-label="拍照" @tap="choose('camera')"><image class="ico" :src="icon('camera')"/></button>
          <button class="text-action line" aria-label="添加照片" @tap="choose('album')"><image class="ico" :src="icon('photo')"/></button>
        </view>
        <view v-if="!linked" class="line gap">
          <picker mode="date" :value="form.date" :end="today" @change="form.date=$event.detail.value">
            <view class="line gap-xs"><image :src="icon('calendar')" class="small"/>{{form.date===today?'今天':form.date}}</view>
          </picker>
          <picker mode="time" :value="form.time" @change="form.time=$event.detail.value">
            <view class="line gap-xs"><image :src="icon('clock')" class="small"/>{{form.time}}</view>
          </picker>
        </view>
      </view>
      <template v-if="!linked">
        <button class="spread full record-details" @tap="details=!details" :aria-expanded="details">
          <text>地点、同桌的人、吃了什么</text><image class="small" :src="icon(details?'down':'right')"/>
        </button>
        <view v-if="details" class="record-fields">
          <input class="field" maxlength="50" v-model="form.place" placeholder="在哪儿吃的"/>
          <view class="line gap">
            <input class="field grow" maxlength="100" v-model="form.companions" placeholder="和谁一起"/>
            <input class="field party-size" type="number" maxlength="3" v-model="form.count" placeholder="人数"/>
          </view>
          <input class="field" maxlength="160" v-model="form.dishes" placeholder="吃了些什么"/>
        </view>
      </template>
      <button v-if="entry" class="text-action danger mt" @tap="remove">删除记录</button>
    </template>
    <template #foot>
      <view class="spread">
        <text class="dim grow">{{k.name}} · {{audience}}</text>
        <button v-if="writing" class="primary" :disabled="busy || s.busy || (!text.trim()&&!preview)" @tap="save">{{busy?'请稍候…':'保存'}}</button>
      </view>
    </template>
  </Sheet>
</template>
