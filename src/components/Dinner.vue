<script setup>
import { computed, ref } from 'vue'
import { s,k,e,me,family,manages,joining,open,nav,doIt,confirm,refresh,scopes,answers,fullDate,face,member,icon,photo,art } from '../store'
import Faces from './Faces.vue'
import Memories from './Memories.vue'
const summary=computed(()=>k.value.events.find(t=>t.id===e.value?.id))
const participants=computed(()=>summary.value?.people || [])
const attending=computed(()=>participants.value.map(member))
const recipients=computed(()=>Object.values(k.value.members).filter(m=>e.value.host===m.id || (e.value.scope==='friends' ||
  (e.value.scope==='private'?e.value.invited.includes(m.id):m.role!=='friend'))))
const done=computed(()=>e.value.stage==='done')
const choosing=computed(()=>e.value.stage==='open')
const dishes=computed(()=>e.value.dishes.filter(d=>d.selected || choosing.value))
const planned=computed(()=>dishes.value.filter(d=>d.selected))
const avoid=computed(()=>attending.value.filter(m=>m.avoid).map(m=>m.name+' · '+m.avoid).join('，'))
const bought=computed(()=>e.value.list.filter(t=>t.done).length)
const mine=ref(false)
const managing=ref('')
const items=computed(()=>e.value.list.filter(t=>!mine.value || t.owner===me.value.id))
const stages={open:'点菜中',fixed:'已定菜单',done:'已散席'}
const tabs=computed(()=>[['menu','这桌菜'],['shopping','采购单'],['people','赴约人'],...(done.value?[['memory','回忆']]:[])])
function changePanel(panel){managing.value='';s.panel=panel}
async function changeStage(stage) {
  const tips={fixed:['定好菜单？','会保留选中的 '+planned.value.length+' 道菜。定好后能继续安排掌勺、补做法，也能重新开放点菜。'],
    open:['重新开放点菜？','大家将可以继续添加想吃的菜。'],done:['为这次相聚收尾？','结束后菜单和采购单将存档，赴约人可以留下照片和感想。']}
  if (await confirm(...tips[stage]) && await doIt('stage',{stage})) changePanel(stage==='done'?'memory':'menu')
}
async function cancel(){
  if (await confirm('取消这次小聚？','这次小聚和菜单会从所有人的日历中移除，取消后无法恢复。','取消小聚') && await doIt('cancelMeal')) nav('home')
}
async function respond(answer){
  if (joining.value && answer!=='yes' && !await confirm('修改赴约状态？','你认领的菜将重新开放，原先的点菜记录仍会保留。')) return
  doIt('respond',{answer},'已回复邀请')
}
const canBuy=computed(()=>joining.value && !done.value)
const buyerNames=computed(()=>attending.value.map(m=>m.name))
function purchase(item,index) {doIt('purchase',{key:item.key,owner:participants.value[index]})}
function removable(item) {
  return canBuy.value && item.extra && (manages.value || e.value.extra.find(t=>t.id===item.extra)?.author===me.value.id)
}
</script>

<template>
  <view v-if="e && summary">
    <view class="spread detail-back">
      <button class="line link" @tap="nav(s.tab)"><image class="ico" :src="icon('left')"/>返回{{s.tab==='past'?'餐桌回忆':'列表'}}</button>
      <button class="text-action" @tap="refresh">刷新</button>
    </view>
    <view class="dinner-cover">
      <image :src="art(e.theme)" class="dinner-art" mode="aspectFill"/>
      <view class="grow dinner-intro">
        <view class="line gap-xs"><text class="tag" :class="e.scope">{{scopes[e.scope]}}</text><text class="dim">{{stages[e.stage]}}</text></view>
        <view class="h1">{{e.title}}</view>
        <view class="line wrap gap-xs dinner-meta">
          <image class="small" :src="icon('clock')"/>{{fullDate(e.date)}} {{e.time}}
          <image class="small" :src="icon('pin')"/>{{e.place}}
        </view>
        <view class="dim mt" v-if="e.message">{{member(e.host).name}} 邀你入席「{{e.message}}」</view>
        <view class="spread mt">
          <button class="line gap" @tap="changePanel('people')"><Faces :ids="participants"/><text class="dim">{{participants.length}} 人赴约</text></button>
          <button class="quiet compact" @tap="open('invitation')"><image class="small" :src="icon('letter')"/>查看请柬</button>
        </view>
      </view>
    </view>
    <view v-if="!done && me.id!==e.host" class="rsvp spread wrap">
      <text>{{e.answers[me.id]?'我的回应':'一起吃饭吧'}}</text>
      <view class="line gap-xs">
        <button v-for="(label,key) in answers" :key="key" class="compact" :class="e.answers[me.id]===key?'primary':'quiet'" @tap="respond(key)">
          {{key==='yes'&&!joining?'欣然赴约':label}}
        </button>
      </view>
    </view>
    <view class="line panel-tabs">
      <button v-for="t in tabs" :key="t[0]" class="tab" :class="{current:t[0]===s.panel}" @tap="changePanel(t[0])">{{t[1]}}</button>
    </view>
    <template v-if="s.panel==='menu'">
      <view class="spread section-head">
        <view class="line"><text class="h2">{{planned.length}} 道菜</text><text class="dim" style="margin-left:12px">{{summary.claimed}} 道有人做</text></view>
        <button class="primary compact" v-if="choosing && joining" @tap="open('addDish')"><image class="small white-ico" :src="icon('plus')"/>点一道菜</button>
      </view>
      <view v-if="!joining && !done" class="hint mb">先回应请柬，赴约后就能一起点菜、掌勺。</view>
      <view v-if="avoid" class="warn mb">留意忌口　{{avoid}}</view>
      <view v-if="!dishes.length" class="empty">
        <image :src="icon('bowl')" class="large-icon"/>{{joining?'先点一道最想吃的吧':'还没人点菜'}}
      </view>
      <view class="dish-grid">
        <view v-for="d in dishes" :key="d.id" class="dish" :class="{excluded:!d.selected}">
          <button class="line gap full" @tap="open('recipe',{r:d,dish:true})">
            <image class="dish-photo" :class="{noimg:!d.image}" :mode="d.image?'aspectFill':'aspectFit'" :src="photo(d.image)"/>
            <view class="grow">
              <view class="h3">{{d.name}}</view>
              <view class="dim">{{member(d.author).name}} 点的 · {{d.fans.length}} 人想吃</view>
              <view class="link">查看菜谱</view>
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
                <text>{{d.cook?member(d.cook).name+' 掌勺':'等人掌勺'}}{{d.bring?' · 自带食材':''}}</text>
              </view>
            </view>
            <button v-if="choosing && joining" class="line gap-xs text-action" :class="{liked:d.fans.includes(me.id)}" @tap="doIt('fan',{dish:d.id})">
              <image class="small" :src="icon('heart')"/>{{d.fans.includes(me.id)?'已想吃':'我也想吃'}}
            </button>
            <button v-if="!done && (manages || (joining && d.cook===me.id))" class="line gap-xs text-action" @tap="managing=managing===d.id?'':d.id">
              {{managing===d.id?'收起':'管理'}}<image class="tiny" :class="{up:managing===d.id}" :src="icon('down')"/>
            </button>
          </view>
          <view v-if="!d.selected && manages && choosing" class="mt">
            <button class="link" @tap="doIt('selectDish',{dish:d.id,selected:true})">放回菜单</button>
          </view>
          <view class="line gap wrap actions" v-if="d.selected && managing===d.id && !done">
            <template v-if="joining && d.cook===me.id">
              <button class="text-action" @tap="managing='';doIt('claim',{dish:d.id,bring:!d.bring})">{{d.bring?'取消自带':'食材我自带'}}</button>
              <button class="text-action" @tap="managing='';doIt('claim',{dish:d.id,release:true})">让出</button>
            </template>
            <button v-if="manages" class="text-action" @tap="managing='';open('assign',{d})">分配掌勺</button>
            <button v-if="manages && choosing" class="text-action" @tap="managing='';doIt('selectDish',{dish:d.id,selected:false})">这次不做</button>
          </view>
        </view>
      </view>
      <view class="host-actions line wrap gap" v-if="manages && !done">
        <button class="primary" v-if="choosing" :disabled="!planned.length" @tap="changeStage('fixed')">定好菜单</button>
        <template v-else>
          <button class="primary" @tap="changeStage('done')">结束小聚</button>
          <button class="secondary" @tap="changeStage('open')">重新点菜</button>
        </template>
        <button class="text-action" @tap="open('plan',{edit:true})">修改请柬</button>
        <button class="text-action danger" @tap="cancel">取消小聚</button>
      </view>
    </template>
    <template v-if="s.panel==='shopping'">
      <view class="spread section-head">
        <view class="h2">备齐 {{bought}} / {{e.list.length}}</view>
        <button v-if="canBuy" class="primary compact" @tap="open('addItem')">补充一项</button>
      </view>
      <view class="spread mb">
        <text class="dim grow">相同食材按单位和负责人合并。改动用量后，请重新核对。</text>
        <button class="link" @tap="mine=!mine">{{mine?'看全部':'只看我的'}}</button>
      </view>
      <view>
        <view v-for="item in items" :key="item.key" class="spread row">
          <button class="line grow gap" @tap="canBuy && doIt('purchase',{key:item.key,done:!item.done})">
            <view class="box center" :class="{on:item.done}">{{item.done?'✓':''}}</view>
            <view class="grow" :class="{strike:item.done}">
              <view>{{item.name}} {{item.amount || ''}}{{item.unit}}</view>
              <view class="dim">{{item.dishes.join('、') || '额外补充'}}</view>
            </view>
          </button>
          <picker :disabled="!canBuy" :range="buyerNames" :value="participants.indexOf(item.owner)" @change="purchase(item,$event.detail.value)">
            <view class="link line gap-xs">{{member(item.owner).name}}<image v-if="canBuy" class="tiny" :src="icon('down')"/></view>
          </picker>
          <button v-if="removable(item)" class="icon-action center" aria-label="移除采购项" @tap="doIt('removeItem',{item:item.extra})"><image class="small" :src="icon('close')"/></button>
        </view>
        <view v-if="!items.length" class="empty">{{mine?'还没有分给你的采购项':'给菜谱补上用料，这里就有清单了。'}}</view>
      </view>
    </template>
    <template v-if="s.panel==='people'">
      <view class="spread section-head">
        <view class="h2">{{participants.length}} 人赴约</view>
        <button class="link" v-if="manages && !done" @tap="open('plan',{edit:true})">修改邀请</button>
      </view>
      <view>
        <view class="row line gap" v-for="m in recipients" :key="m.id">
          <image class="avatar" :src="face(m.avatar)"/>
          <view class="grow">
            <view>{{m.name}}{{m.id===e.host?' · 发起人':''}}</view>
            <template v-if="e.answers[m.id]==='yes'">
              <view class="dim" v-if="m.taste">{{m.taste}}</view>
              <view class="danger" v-if="m.avoid">忌口 · {{m.avoid}}</view>
            </template>
          </view>
          <text class="tag">{{answers[e.answers[m.id]] || '未回应'}}</text>
        </view>
      </view>
    </template>
    <Memories v-if="s.panel==='memory' && done"/>
  </view>
</template>
