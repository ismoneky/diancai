<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { usePage } from '@/composables/usePage'
import { k, e, me, manages, joining, open, openWish, visit, nav, doIt, confirm, refresh, scopes, answers, member, dishByline, icon, photo, face, art, shareParams, reminder } from '@/stores'
import { computed, ref } from 'vue'
import Faces from '@/components/Faces.vue'
import Memories from '@/components/Memories.vue'
import MeetingFacts from '@/components/MeetingFacts.vue'
import WantButton from '@/components/WantButton.vue'
import InviteReminder from '@/components/InviteReminder.vue'
import GuestRequests from '@/components/GuestRequests.vue'
import {menuSummary,meetingInfo} from '@/utils/meeting'

defineOptions({ inheritAttrs:false })

const summary=computed(()=>k.value.events.find(t=>t.id===e.value?.id))
const participants=computed(()=>summary.value?.people || [])
const attending=computed(()=>participants.value.map(member))
const recipients=computed(()=>{
  const meal=e.value
  const members=Object.values(k.value.members)
  if (meal.stage==='done') return participants.value.map(id=>({id,...member(id,meal)}))
  if (k.value.guest) return members
  const invited=members.filter(m=>meal.host===m.id || meal.invited.includes(m.id) || meal.scope==='friends' ||
    (meal.scope==='family' && m.role!=='friend'))
  return [...invited,...Object.values(meal.guests || {}).filter(m=>!k.value.members[m.id])]
})
const done=computed(()=>e.value.stage==='done')
const choosing=computed(()=>e.value.stage==='open')
const dishes=computed(()=>e.value.dishes.filter(d=>d.selected || choosing.value))
const planned=computed(()=>dishes.value.filter(d=>d.selected))
const ownDishes=computed(()=>planned.value.filter(d=>d.cook===me.value.id).map(d=>d.name).join('、'))
const bought=computed(()=>e.value.list.filter(item=>item.done).length)
const avoid=computed(()=>attending.value.filter(m=>m.avoid).map(m=>m.name+' · '+m.avoid).join('，'))
const managing=ref('')
const stages={open:'点菜中',fixed:'菜单已定',done:'已散席'}
const hasMemory=computed(()=>done.value || !!summary.value?.memoryCount || (joining.value && e.value.date===page.today))
const tabs=computed(()=>[['menu','这桌菜'],...(k.value.guest?[]:[['shopping','采购单']]),['people','赴约人'],...(hasMemory.value?[['memory','回忆']]:[])])
const panel = ref('menu')
const { page, reload, top } = usePage('dinner', query => {
  if (hasMemory.value && query.panel === 'memory') panel.value = 'memory'
  if (query.panel==='people') panel.value='people'
  const wish = k.value.wishes.find(w => w.id === query.wish)
  if (wish && choosing.value && joining.value) openWish(wish)
})
function changePanel(next) {
  managing.value = ''
  if (next === 'shopping') visit('shopping')
  else panel.value = next
}
async function changeStage(stage) {
  const tips={fixed:['确定这 '+planned.value.length+' 道菜？','定好后暂停点菜，仍可安排掌勺、补做法。'],
    open:['重新开放点菜？','大家可以继续加菜。'],done:['结束小聚？','菜单和采购单将存档，赴约人可以上传照片、留言。']}
  if (await confirm(...tips[stage]) && await doIt('stage',{stage})) {
    changePanel(stage==='done'?'memory':'menu')
    uni.pageScrollTo({scrollTop:0,duration:180})
  }
}
async function cancel(){
  if (await confirm('取消这次小聚？','小聚和菜单将从所有人的日历中移除，无法恢复。','取消小聚') && await doIt('cancelMeal')) nav('gatherings')
}
async function respond(answer){
  if (joining.value && answer!=='yes' && !await confirm('更改回应？','你认领的菜将让出，点菜记录保留。')) return
  doIt('respond',{answer},'已回复')
}
async function removeGuest(person) {
  if (await confirm('移除'+person.name+'？','移除后，对方无法再打开这次小聚，已发布的内容会保留。','移除')) {
    await doIt('removeGuest',{uid:person.id},'已移除')
  }
}

onShareAppMessage(() => shareParams('dinner'))
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload" title="小聚详情" wide :fallback="k.guest?'gatherings':'home'">
    <template #right><button class="text-action" @tap="refresh">刷新</button></template>
    <view v-if="e && summary">
      <view class="dinner-cover" :class="{condensed:joining||done}">
        <image v-if="!joining&&!done" :src="art(e.theme)" class="dinner-art" mode="aspectFill"/>
        <view class="grow dinner-intro">
          <view class="line gap-xs"><text class="tag" :class="e.scope">{{k.guest?member(e.host).name+'邀我':scopes[e.scope]}}</text><text class="dim">{{stages[e.stage]}}</text></view>
          <view class="h1">{{e.title}}</view>
          <MeetingFacts :meal="e" compact/>
          <view class="dim mt" v-if="!joining&&!done&&meetingInfo(e.message).message">{{member(e.host).name}} 邀你入席「{{meetingInfo(e.message).message}}」</view>
          <view class="spread mt">
            <button class="line gap" @tap="changePanel('people')"><Faces :ids="participants"/><text class="dim">{{participants.length}} 人赴约</text></button>
            <button class="quiet compact" @tap="visit('invitation')"><image class="small" :src="icon('letter')"/>请柬</button>
          </view>
        </view>
      </view>
      <view v-if="!done && me.id!==e.host && (!joining || panel==='people')" class="rsvp spread wrap">
        <text>{{e.answers[me.id]?'我的回应':'一起吃饭吧'}}</text>
        <view class="line gap-xs">
          <button v-for="(label,key) in answers" :key="key" class="compact" :class="e.answers[me.id]===key?'primary':'quiet'" @tap="respond(key)">
            {{key==='yes'&&!joining?'欣然赴约':label}}
          </button>
        </view>
      </view>
      <InviteReminder v-if="!done && !k.guest && reminder.prompt===e.id"/>
      <button v-if="e.requests?.length && panel!=='people'" class="hint spread full" @tap="changePanel('people')">
        <text>{{e.requests.length}} 位朋友等你确认</text><text class="link">查看</text>
      </button>
      <view class="line panel-tabs">
        <button v-for="t in tabs" :key="t[0]" class="tab" :class="{current:t[0]===panel}" @tap="changePanel(t[0])">{{t[1]}}</button>
      </view>
      <template v-if="panel==='menu'">
        <view class="spread section-head">
          <view class="line"><text class="h2">{{planned.length}} 道菜</text><text class="dim" style="margin-left:12px">{{summary.claimed}} 道有人做</text></view>
          <button class="primary compact" v-if="choosing && joining" @tap="visit('search')"><image class="small white-ico" :src="icon('plus')"/>点菜</button>
          <button class="primary compact" v-if="e.stage==='fixed' && joining && planned.length" @tap="visit('cooking',{prep:1})">开始备餐</button>
        </view>
        <view class="dim mb" v-if="planned.length">{{menuSummary(planned)}}</view>
        <view v-if="e.stage==='fixed' && !k.guest" class="hint mb">
          <button class="spread full" @tap="visit('shopping')">已备 {{bought}} / {{e.list.length}}<text class="link">采购单</text></button>
          <view v-if="ownDishes" class="mt">我来做 · {{ownDishes}}</view>
        </view>
        <view v-if="!joining && !done" class="hint mb">{{choosing?'赴约后可点菜、掌勺。':'菜单已定，赴约后可掌勺。'}}</view>
        <view v-if="avoid" class="warn mb">忌口 · {{avoid}}</view>
        <view v-if="!dishes.length" class="empty">
          <image :src="icon('bowl')" class="large-icon"/>{{joining?'点道喜欢的菜吧':'还没人点菜'}}
        </view>
        <view class="dish-grid">
          <view v-for="d in dishes" :key="d.id" class="dish" :class="{excluded:!d.selected}">
            <button class="line gap full" @tap="visit('recipe',{dish:d.id})">
              <image class="dish-photo" :class="{noimg:!d.image}" :mode="d.image?'aspectFill':'aspectFit'" :src="photo(d.image)"/>
              <view class="grow">
                <view class="h3">{{d.name}}</view>
                <view class="dim">{{dishByline(d)}}</view>
                <view class="link">详情</view>
              </view>
              <image class="small" :src="icon('right')"/>
            </button>
            <view v-if="d.preference" class="dim mt">{{d.preference}}</view>
            <view class="dish-controls line wrap" v-if="d.selected">
              <view class="grow">
                <button v-if="joining && !done && !d.cook" class="link line gap-xs" @tap="open('claim',{d})">
                  <image class="small" :src="icon('chef')"/>我来做
                </button>
                <view v-else class="line gap-xs dim">
                  <image class="small" :src="icon('chef')"/>
                  <text>{{d.cook?member(d.cook).name+' 掌勺':'待认领'}}{{d.bring?' · 自带食材':''}}</text>
                </view>
              </view>
              <WantButton v-if="choosing && joining" :name="d.name" :active="d.fans.includes(me.id)" @toggle="doIt('fan',{dish:d.id})"/>
              <button v-if="!done && (manages || (joining && d.cook===me.id))" class="line gap-xs text-action" @tap="managing=managing===d.id?'':d.id">
                {{managing===d.id?'收起':'管理'}}<image class="tiny" :class="{up:managing===d.id}" :src="icon('down')"/>
              </button>
            </view>
            <view v-if="!d.selected && manages && choosing" class="mt">
              <button class="link" @tap="doIt('selectDish',{dish:d.id,selected:true})">放回菜单</button>
            </view>
            <view class="line gap wrap actions" v-if="d.selected && managing===d.id && !done">
              <template v-if="joining && d.cook===me.id">
                <button class="text-action" @tap="managing='';doIt('claim',{dish:d.id,bring:!d.bring})">{{d.bring?'取消自带':'自带食材'}}</button>
                <button class="text-action" @tap="managing='';doIt('claim',{dish:d.id,release:true})">让出</button>
              </template>
              <button v-if="manages" class="text-action" @tap="managing='';open('assign',{d})">分配掌勺</button>
              <button v-if="manages && choosing" class="text-action" @tap="managing='';doIt('selectDish',{dish:d.id,selected:false})">这次不做</button>
            </view>
          </view>
        </view>
        <view class="host-actions line wrap gap" v-if="manages && !done">
          <button class="primary" v-if="choosing" :disabled="!planned.length" @tap="changeStage('fixed')">定菜单</button>
          <template v-else>
            <button class="primary" @tap="changeStage('done')">结束小聚</button>
            <button class="secondary" @tap="changeStage('open')">继续点菜</button>
          </template>
          <button class="text-action" @tap="visit('create')">修改</button>
          <button class="text-action danger" @tap="cancel">取消小聚</button>
        </view>
      </template>
      <template v-if="panel==='people'">
        <GuestRequests/>
        <view class="spread section-head">
          <view class="h2">{{participants.length}} 人赴约</view>
          <button class="link" v-if="manages && !done" @tap="visit('create')">修改</button>
        </view>
        <view>
          <view class="row line gap" v-for="m in recipients" :key="m.id">
            <image class="avatar" :src="face(m.avatar)"/>
            <view class="grow">
              <view>{{m.name}}{{m.id===e.host?' · 发起人':e.guests?.[m.id] && (k.guest || !k.members[m.id])?' · 来宾':''}}</view>
              <template v-if="e.answers[m.id]==='yes'">
                <view class="dim" v-if="m.taste">{{m.taste}}</view>
                <view class="danger" v-if="m.avoid">忌口 · {{m.avoid}}</view>
              </template>
            </view>
            <text class="tag">{{answers[e.answers[m.id]] || '未回应'}}</text>
            <button v-if="!done && e.host===me.id && (!k.members[m.id] || (e.scope==='family' && m.role==='friend' && e.invited.includes(m.id)))" class="text-action danger" @tap="removeGuest(m)">移除</button>
          </view>
        </view>
      </template>
      <Memories v-if="panel==='memory' && hasMemory"/>
    </view>
  </PageShell>
</template>
