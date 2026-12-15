<script setup>
import { reactive,computed } from 'vue'
import { s,k,e,me,top,open,close,doIt,copyInvite,scopes,answers,themes,nowDate,fullDate,member,face,art,manages,confirm,toast } from '../store'
import Sheet from './Sheet.vue'
const { type,data }=top.value
const editing=data.edit && e.value
const host=editing ? e.value.host : me.value.id
const f=reactive(editing ? {
  title:e.value.title,place:e.value.place,date:e.value.date,time:e.value.time,message:e.value.message,
  invited:[...e.value.invited],theme:e.value.theme,scope:e.value.scope
} : {title:'',place:k.value.name,date:data.date || nowDate(),time:'18:30',message:themes.garden[1],invited:[],theme:'garden',scope:'private'})
const recipients=computed(()=>Object.values(k.value.members).filter(m=>m.id!==host))
const guestNames=computed(()=>e.value?.invited.map(u=>member(u).name).join('、'))
const audiences={private:'自己选人',family:'只邀家人',friends:'全部亲友'}
const hints={private:'只有你选中的人能看见。先留空也可以，之后再来邀请。',family:'厨房的创建人和家人会收到邀请。',friends:'厨房里的所有家人和好友都可以看到并报名。'}
function toggle(uid) {
  const i=f.invited.indexOf(uid)
  if (i===-1) f.invited.push(uid)
  else f.invited.splice(i,1)
}
function selectTheme(theme){
  if (!f.message || f.message===themes[f.theme][1]) f.message=themes[theme][1]
  f.theme=theme
}
async function save() {
  if (!f.title.trim()) return toast('请填写请柬标题')
  if (editing && (f.scope!==editing.scope || editing.invited.some(u=>!f.invited.includes(u))) &&
    !await confirm('更改邀请范围？','新受邀的人可以看到现有菜单，移出的人将失去访问权限。')) return
  if (await doIt(editing?'editMeal':'createMeal',{meal:editing?.id || '',data:f})) {
    close(true)
    s.panel='menu'
    uni.pageScrollTo({scrollTop:0,duration:0})
    open('invitation')
  }
}
async function answer(v){
  if (await doIt('respond',{answer:v},'已回复邀请')) close(true)
}
</script>

<template>
  <Sheet v-if="type==='plan'" :title="editing?'修改请柬':'写张请柬'" wide>
    <view class="label">挑一张请柬</view>
    <view class="theme-list">
      <button v-for="(t,key) in themes" :key="key" class="theme-choice" :class="{picked:key===f.theme}" @tap="selectTheme(key)">
        <image :src="art(key)" mode="aspectFill"/>{{t[0]}}
      </button>
    </view>
    <view class="label">请柬标题</view>
    <input class="field" v-model="f.title" maxlength="30" placeholder="比如 周六来家里吃火锅"/>
    <view class="line gap">
      <view class="grow"><view class="label">哪一天</view><picker mode="date" :value="f.date" @change="f.date=$event.detail.value"><view class="field">{{f.date}}</view></picker></view>
      <view class="grow"><view class="label">几点开饭</view><picker mode="time" :value="f.time" @change="f.time=$event.detail.value"><view class="field">{{f.time}}</view></picker></view>
    </view>
    <view class="label">在哪儿吃</view>
    <input class="field" v-model="f.place" maxlength="50" placeholder="写下见面的地方"/>
    <view class="label">想邀请谁</view>
    <view class="line gap-xs">
      <button class="grow compact" v-for="(title,key) in audiences" :key="key" :class="f.scope===key?'primary':'quiet'" @tap="f.scope=key">{{title}}</button>
    </view>
    <view class="dim mt">{{hints[f.scope]}}</view>
    <view class="line wrap gap-xs mt" v-if="f.scope==='private'">
      <button v-for="m in recipients" :key="m.id" class="line invitee" :class="{picked:f.invited.includes(m.id)}" @tap="toggle(m.id)">
        <image :src="face(m.avatar)" class="avatar"/>{{m.name}}{{f.invited.includes(m.id)?' ✓':''}}
      </button>
      <view v-if="!recipients.length" class="hint">厨房里还没有其他人，可以先写好请柬，等好友加入厨房后再邀请。</view>
    </view>
    <view class="label">想对大家说</view>
    <textarea class="field" v-model="f.message" maxlength="160"/>
    <template #foot>
      <button class="primary full" :disabled="s.busy" @tap="save">{{editing?'保存请柬':'生成请柬'}}</button>
    </template>
  </Sheet>
  <Sheet v-else-if="e" title="邀你入席">
    <view class="invitation">
      <image :src="art(e.theme)" class="invitation-art" mode="aspectFill"/>
      <view class="invitation-body">
        <view class="dim">{{member(e.host).name}} 敬邀 · {{scopes[e.scope]}}</view>
        <view class="h2 serif">{{e.title}}</view>
        <view class="letter">{{e.message}}</view>
        <view>{{fullDate(e.date)}} · {{e.time}}</view>
        <view>{{e.place}}</view>
      </view>
    </view>
    <view v-if="e.scope==='private' && manages" class="dim mt">仅限{{e.invited.length?guestNames:'发起人'}}查看。邀请新朋友时，请先让对方加入厨房，再修改请柬。</view>
    <view v-if="me.id!==e.host && e.stage!=='done'" class="line gap-xs mt">
      <button v-for="(label,key) in answers" :key="key" class="grow compact" :class="e.answers[me.id]===key?'primary':'secondary'" @tap="answer(key)">{{key==='yes'?'欣然赴约':label}}</button>
    </view>
    <template #foot>
      <view class="line gap">
        <button v-if="manages && e.stage!=='done'" class="quiet" @tap="open('plan',{edit:true})">修改请柬</button>
        <!-- #ifdef H5 -->
        <button class="primary grow" @tap="copyInvite">复制请柬链接</button>
        <!-- #endif -->
        <!-- #ifdef MP-WEIXIN -->
        <button class="primary grow" open-type="share">分享请柬</button>
        <!-- #endif -->
      </view>
    </template>
  </Sheet>
</template>
