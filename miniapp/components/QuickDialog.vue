<script setup>
import { ref,reactive } from 'vue'
import { s,me,k,e,top,open,close,nav,doIt,member,icon,when,showMeal,visit,joinFromLink,toast } from '@/stores'
import { scanLogin, selfHosted, previewMode } from '@/api'
import Sheet from './Sheet.vue'
import ProfileFields from './ProfileFields.vue'
import {profileDraft,profileData,displayName} from '@/utils/profile'

const { type,data }=top.value
const names={ profile:'我的资料', newKitchen:'创建厨房', join:'加入厨房',
  wish:'许个愿',addItem:'补充清单',collect:'收进厨房',assign:'安排掌勺',claim:'我来做',rename:'厨房改名',pickMeal:'选一桌' }
const submits={profile:'保存',newKitchen:'创建',join:'接受邀请',wish:'许愿',addItem:'添加',
  collect:'收录',rename:'保存',assign:'保存',claim:'认领'}
// 原生头像选择器返回时页面可能重新挂载，草稿随弹窗关闭而释放。
const profile=reactive(data.profileDraft || profileDraft(me.value))
const checking=ref(false)
const previewJoin=type==='join' && !data.name
function copyId(){ uni.setClipboardData({data:me.value.id}) }
function workspace(){
  // #ifdef H5
  window.location.href='/admin/'
  // #endif
}
const setupProfile=type==='profile' || (!previewJoin && (me.value.needsProfile || !me.value.name) &&
  (type==='join' || type==='newKitchen'))
if (setupProfile) data.profileDraft=profile
const input=ref(type==='rename'? k.value.name : type==='collect'? data.d.name : data.name||'')
if (type==='collect' && k.value.recipes.some(r=>r.name===input.value)) input.value=input.value.slice(0,27)+'（新做法）'
const starter=ref(true)
const note=ref('')
const code=ref(data.code || '')
const cook=ref(data.d?.cook || '')
const bring=ref(!!data.d?.bring)
const attendees=k.value.events.find(i=>i.id===e.value?.id)?.people || []
function chooseMeal(m) {
  if(data.recipe) open('quickOrder',{meal:m,recipe:data.recipe})
  else showMeal(m.id,'menu',data.wish.id)
}
async function submit() {
  if (checking.value || s.busy || profile.reading) return
  if (previewJoin) {
    checking.value=true
    try { await joinFromLink(code.value) }
    catch(err) { toast(err.message || '请检查邀请码') }
    finally { checking.value=false }
    return
  }
  if (setupProfile && !displayName(profile)) return toast('留个朋友认得的名字')
  if (type==='profile') {
    const details={...profileData(profile),taste:profile.taste,avoid:profile.avoid}
    if (!await doIt('profile',{data:details},data.next?'':'已保存')) return
    close()
    if (data.next) visit(data.next.name,data.next.params,data.next.replace)
    return
  }
  let success=''
  const p={name:input.value}
  if (setupProfile) p.profile=profileData(profile)
  if (type==='newKitchen') Object.assign(p,{starter:starter.value,meal:''})
  if (type==='join') Object.assign(p,{invitation:data.code,meal:''})
  if (type==='wish') p.note=note.value
  if (type==='addItem') p.text=input.value
  if (data.d) Object.assign(p,{dish:data.d.id,bring:bring.value,cook:cook.value})
  if (type==='collect') success='已收进厨房'
  if (await doIt(type==='newKitchen'?'createKitchen':type,p,success)) {
    if (type==='newKitchen' || type==='join') nav('home')
    else close()
  }
}
</script>

<template>
  <Sheet :title="names[type]" @close="close">
    <template v-if="type==='pickMeal'">
      <view class="dim">{{(data.recipe||data.wish).name}}</view>
      <button v-for="m in data.meals" :key="m.id" class="row spread full" @tap="chooseMeal(m)">
        <view class="grow">{{m.title}}<view class="dim">{{when(m.date)}} {{m.time}} · {{m.place}}</view></view>
        <image class="ico" :src="icon('right')"/>
      </button>
    </template>
    <view v-if="type==='join' && data.name" class="join-summary">
      <view class="h3">邀你加入「{{data.name}}」</view>
      <view class="dim">加入后可以一起写日记，也能翻看以前的记录。</view>
    </view>
    <template v-if="setupProfile">
      <ProfileFields :form="profile" :avatars="s.settings.avatars"/>
      <template v-if="type==='profile' && !data.next">
        <view class="label">喜欢的口味</view>
        <input class="field" v-model="profile.taste" maxlength="80" placeholder="例如爱吃辣、少油"/>
        <view class="label">忌口与过敏</view>
        <input class="field" v-model="profile.avoid" maxlength="80" placeholder="如实填写，方便掌勺的人留意"/>
        <view v-if="previewMode" class="dim mt">体验版仅保存在本机。</view>
        <view v-else class="dim mt">已加入的厨房成员可见。</view>
        <template v-if="selfHosted">
          <!-- #ifdef MP-WEIXIN -->
          <button class="secondary full mt" @tap="scanLogin">扫码登录电脑工作台</button>
          <!-- #endif -->
          <!-- #ifdef H5 -->
          <button class="secondary full mt" @tap="workspace">打开厨房工作台</button>
          <!-- #endif -->
          <button class="link mt" @tap="copyId">复制用户 ID</button>
        </template>
      </template>
    </template>
    <template v-if="type==='newKitchen' || type==='rename'">
      <view class="label">厨房名称</view>
      <input class="field" v-model="input" maxlength="16" placeholder="例如 梧桐小院"/>
      <button v-if="type==='newKitchen'" class="toggle line gap" @tap="starter=!starter">
        <view class="box center" :class="{on:starter}">{{starter?'✓':''}}</view>添加家常菜谱
      </button>
    </template>
    <template v-if="type==='join' && !data.name">
      <view class="label">厨房邀请码</view>
      <input v-model="code" class="field" maxlength="250" placeholder="粘贴邀请码或链接"/>
    </template>
    <template v-if="type==='wish'">
      <view class="label">下次想吃什么？</view>
      <input class="field" v-model="input" maxlength="32" placeholder="比如，小时候吃的糖醋排骨"/>
      <view class="label">捎句话</view>
      <textarea class="field" v-model="note" maxlength="80" placeholder="有什么特别想念的味道？"/>
    </template>
    <template v-if="type==='addItem'">
      <view class="label">食材或用品</view>
      <input class="field" v-model="input" maxlength="64" placeholder="例如 苹果 3个"/>
    </template>
    <template v-if="type==='collect'">
      <view class="dim">单独保存一份，后续修改互不影响。</view>
      <view class="label">收录名称</view>
      <input class="field" v-model="input" maxlength="32"/>
    </template>
    <template v-if="type==='assign' || type==='claim'">
      <view class="h3">{{data.d.name}}</view>
      <view v-if="type==='assign'" class="line wrap gap mt">
        <button class="compact" :class="!cook?'primary':'quiet'" @tap="cook=''">待定</button>
        <button v-for="u in attendees" :key="u" class="compact" :class="cook===u?'primary':'quiet'" @tap="cook=u">{{member(u).name}}</button>
      </view>
      <button v-if="cook || type==='claim'" class="line gap toggle" @tap="bring=!bring">
        <view class="box center" :class="{on:bring}">{{bring?'✓':''}}</view>掌勺人自带食材
      </button>
    </template>
    <template #foot>
      <button v-if="submits[type]" class="primary full" :disabled="s.busy || checking || profile.reading" @tap="submit">{{previewJoin?'查看邀请':submits[type]}}</button>
    </template>
  </Sheet>
</template>

<style>
.join-summary { margin-bottom:16px; overflow-wrap:anywhere; }
.join-summary .dim { margin-top:5px; line-height:1.6; }
</style>
