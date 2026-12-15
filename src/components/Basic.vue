<script setup>
import { ref,reactive } from 'vue'
import { s,me,k,e,owner,family,roles,top,open,close,nav,doIt,switchKitchen,copyInvite,member,icon,face,confirm,when,showMeal,openWish } from '../store'
import Sheet from './Sheet.vue'

const { type,data }=top.value
const names={ profile:'我的资料', newKitchen:'创建家庭厨房', join:'加入厨房', rooms:'一方烟火', members:'家人与好友',
  wish:'许个愿',addItem:'补充清单',collect:'收进厨房',assign:'安排掌勺',claim:'我来做',rename:'给厨房取名',pickMeal:'加到哪一桌？' }
const submits={profile:'保存资料',newKitchen:'创建厨房',join:'接受邀请',wish:'放进许愿池',addItem:'加入清单',
  collect:'确认收录',rename:'保存',assign:'保存安排',claim:'认领这道菜'}
const profile=reactive({name:me.value.name || '',avatar:me.value.avatar || 0,taste:me.value.taste || '',avoid:me.value.avoid || ''})
const setupProfile=type==='profile' || (!profile.name && (type==='join' || type==='newKitchen'))
const input=ref(type==='rename'? k.value.name : type==='collect'? data.d.name : '')
if (type==='collect' && k.value.recipes.some(r=>r.name===input.value)) input.value=input.value.slice(0,27)+'（新做法）'
const starter=ref(true)
const note=ref('')
const code=ref(data.code || '')
const cook=ref(data.d?.cook || '')
const bring=ref(!!data.d?.bring)
const attendees=k.value.events.find(i=>i.id===e.value?.id)?.people || []
async function chooseMeal(m) {
  await showMeal(m.id)
  if (s.meal?.id===m.id) openWish(data.wish)
}
async function submit() {
  if (setupProfile && !await doIt('profile',{data:profile},type==='profile'?'资料已保存':'')) return
  if (type==='profile') return close()
  let success=''
  const p={name:input.value}
  if (type==='newKitchen') Object.assign(p,{starter:starter.value,meal:''})
  if (type==='join') Object.assign(p,{invitation:code.value.trim().split('join=').pop(),meal:''})
  if (type==='wish') p.note=note.value
  if (type==='addItem') p.text=input.value
  if (data.d) Object.assign(p,{dish:data.d.id,bring:bring.value,cook:cook.value})
  if (type==='collect') success='已收进厨房'
  if (await doIt(type==='newKitchen'?'createKitchen':type,p,success)) {
    if (type==='newKitchen' || type==='join') nav('home')
    else close(type==='collect')
  }
}
async function changeRole(uid,role) {
  const name=member(uid).name
  if (await confirm(role==='remove'?'移除'+name+'？':'将'+name+'设为'+roles[role]+'？',
    role==='remove'?'对方将失去访问权，现有厨房邀请码也会失效。':role==='family'?'家人能管理厨房菜谱、发起小聚、邀请新成员。':'对方将失去共同管理权限。'))
    await doIt('member',{uid,role})
}
async function rotate() {
  if (await confirm('更换邀请码？','之前的加入链接和邀请码会立即失效。')) await doIt('rotate',{},'已更换邀请码')
}
</script>

<template>
  <Sheet :title="names[type]">
    <template v-if="type==='pickMeal'">
      <view class="dim">为「{{data.wish.name}}」选一次你已赴约的小聚。</view>
      <button v-for="m in data.meals" :key="m.id" class="row spread full" @tap="chooseMeal(m)">
        <view class="grow">{{m.title}}<view class="dim">{{when(m.date)}} {{m.time}}</view></view>
        <image class="ico" :src="icon('right')"/>
      </button>
    </template>
    <template v-if="type==='rooms'">
      <view class="dim">我的厨房和常去做客的地方</view>
      <button v-for="r in s.rooms" :key="r.id" class="row spread full" @tap="switchKitchen(r.id)">
        <image class="ico" :src="icon('home')"/><text class="grow truncate">{{r.name}}</text><text class="tag">{{roles[r.role]}}</text>
        <image class="ico" :src="icon(r.id===k.id?'check':'right')"/>
      </button>
      <button class="link line gap-xs mt" @tap="open('members')"><image class="ico" :src="icon('people')"/>当前厨房的家人与好友</button>
      <button v-if="family" class="link mt" @tap="open('rename')">修改厨房名称</button>
    </template>
    <template v-if="type==='members'">
      <view class="dim">{{ k.name }} · 家人共同管理厨房，好友可以赴约点菜、许愿。</view>
      <view class="row spread wrap" v-for="m in k.members" :key="m.id">
        <image class="avatar" :src="face(m.avatar)"/>
        <view class="grow"><view>{{m.name}}</view><view class="dim">{{roles[m.role]}}</view></view>
        <template v-if="owner && m.id!==me.id">
          <button class="link" @tap="changeRole(m.id,m.role==='family'?'friend':'family')">{{m.role==='family'?'设为好友':'设为家人'}}</button>
          <button class="text-action danger" @tap="changeRole(m.id,'remove')">移除</button>
        </template>
      </view>
      <view v-if="family" class="hint mt">持邀请链接或邀请码的人可以加入厨房成为好友。请柬如果选了「自己选人」，记得单独勾选想邀请的新好友。
        <button class="link mt" @tap="rotate">更换邀请码</button>
      </view>
    </template>
    <view v-if="type==='join' && data.name" class="letter center">「{{data.name}}」邀你来家里做客</view>
    <template v-if="setupProfile">
      <view class="label">选个头像</view>
      <view class="line wrap gap-xs">
        <button v-for="i in 9" :key="i" class="face-choice center" :class="{picked:profile.avatar===i-1}" @tap="profile.avatar=i-1">
          <image class="avatar" :src="face(i-1)"/>
        </button>
      </view>
      <view class="label">怎么称呼你</view>
      <input class="field" v-model="profile.name" maxlength="15" placeholder="你的昵称"/>
      <template v-if="type==='profile'">
        <view class="label">喜欢的口味</view>
        <input class="field" v-model="profile.taste" maxlength="80" placeholder="例如爱吃辣、少油"/>
        <view class="label">忌口与过敏</view>
        <input class="field" v-model="profile.avoid" maxlength="80" placeholder="如实填写，方便掌勺的人留意"/>
        <view class="dim mt">这些资料会在你加入的厨房中与成员共享。</view>
      </template>
    </template>
    <template v-if="type==='newKitchen' || type==='rename'">
      <view class="label">厨房名称</view>
      <input class="field" v-model="input" maxlength="16" placeholder="例如 梧桐小院"/>
      <button v-if="type==='newKitchen'" class="toggle line gap" @tap="starter=!starter">
        <view class="box center" :class="{on:starter}">{{starter?'✓':''}}</view>放入一组家常菜谱，之后可以修改
      </button>
    </template>
    <template v-if="type==='join' && !data.name">
      <view class="label">厨房邀请码</view>
      <input v-model="code" class="field" maxlength="250" placeholder="粘贴好友发来的厨房邀请码或链接"/>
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
      <view class="dim">保存一份独立的菜谱。以后再改这顿饭的做法，厨房里的版本会保持原样。</view>
      <view class="label">收录名称</view>
      <input class="field" v-model="input" maxlength="32"/>
    </template>
    <template v-if="type==='assign' || type==='claim'">
      <view class="h3">{{data.d.name}}</view>
      <view v-if="type==='assign'" class="line wrap gap mt">
        <button class="compact" :class="!cook?'primary':'quiet'" @tap="cook=''">暂时空缺</button>
        <button v-for="u in attendees" :key="u" class="compact" :class="cook===u?'primary':'quiet'" @tap="cook=u">{{member(u).name}}</button>
      </view>
      <button v-if="cook || type==='claim'" class="line gap toggle" @tap="bring=!bring">
        <view class="box center" :class="{on:bring}">{{bring?'✓':''}}</view>掌勺人自带食材，单独记在其名下
      </button>
    </template>
    <template #foot>
      <view v-if="type==='rooms'" class="line gap">
        <button class="secondary grow" @tap="open('join')">加入厨房</button>
        <button class="primary grow" @tap="open('newKitchen')">创建厨房</button>
      </view>
      <view v-else-if="type==='members' && family" class="line gap">
        <!-- #ifdef MP-WEIXIN -->
        <button class="quiet" @tap="copyInvite">复制邀请码</button>
        <button class="primary grow" open-type="share">邀请好友</button>
        <!-- #endif -->
        <!-- #ifdef H5 -->
        <button class="primary grow" @tap="copyInvite">复制厨房邀请链接</button>
        <!-- #endif -->
      </view>
      <button v-else-if="submits[type]" class="primary full" :disabled="s.busy" @tap="submit">{{submits[type]}}</button>
    </template>
  </Sheet>
</template>
