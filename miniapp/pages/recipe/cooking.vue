<script setup>
import {computed,ref,reactive} from 'vue'
import {onShow,onHide,onUnload} from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import {usePage} from '@/composables/usePage'
import {k,e,me,member,toast,pad,icon,scopedKey} from '@/stores'
import {back} from '@/utils/navigation'

defineOptions({inheritAttrs:false})
const current=ref('')
const progress=reactive({})
const now=ref(Date.now())
const durations=[30,60,120,180,300,480,600,900,1200,1800,2700,3600,5400,7200]
const options=durations.map(n=>n<60?n+' 秒':n/60+' 分钟')
const seconds=ref(300)
const lines=value=>(value||'').split('\n').map(item=>item.trim()).filter(Boolean)
const {page,reload,top}=usePage('cooking',query=>{
  const saved=uni.getStorageSync(storageKey.value)
  for(const dish of dishes.value) {
    const record=saved?.[dish.id]
    if(record && record.rev===dish.rev) progress[dish.id]=record
  }
  current.value=query.dish || query.recipe || dishes.value.find(d=>!progress[d.id]?.done)?.id || ''
  tick()
})
const mealMode=computed(()=>!!(page.query.dish||page.query.prep))
const storageKey=computed(()=>scopedKey('ss-steps-'+me.value.id+'-'+k.value.id+'-'+(mealMode.value?page.query.meal:page.query.recipe)))
const dishes=computed(()=>{
  if(!mealMode.value)return k.value.recipes.filter(r=>r.id===page.query.recipe)
  const list=(e.value?.dishes||[]).filter(d=>d.selected||d.id===page.query.dish)
  const mine=list.filter(d=>d.cook===me.value.id)
  return page.query.prep && mine.length ? mine : list.sort((a,b)=>Number(b.cook===me.value.id)-Number(a.cook===me.value.id))
})
const dish=computed(()=>dishes.value.find(d=>d.id===current.value)||(page.query.prep?dishes.value[0]:null))
const avoid=computed(()=>mealMode.value&&e.value?Object.keys(e.value.answers).filter(id=>e.value.answers[id]==='yes')
  .map(member).filter(m=>m.avoid).map(m=>m.name+' · '+m.avoid).join('，'):'')
const steps=computed(()=>lines(dish.value?.steps))
const ingredients=computed(()=>lines(dish.value?.ingredients).join(' · '))
const state=computed(()=>progress[dish.value?.id]||{})
const step=computed(()=>Math.max(0,Math.min(state.value.step||0,steps.value.length-1)))
const active=computed(()=>dishes.value.filter(d=>progress[d.id]?.until && d.id!==dish.value?.id))
function persist(){
  try{uni.setStorageSync(storageKey.value,{...progress})}catch{toast('本次进度只在页面内保留')}
}
function update(patch){
  progress[dish.value.id]={...state.value,rev:dish.value.rev,...patch}
  persist()
}
function countdown(until){
  const n=Math.max(0,Math.ceil((until-now.value)/1000))
  return n?pad(Math.floor(n/60))+':'+pad(n%60):'时间到'
}
function toggleTimer(){
  now.value=Date.now()
  update({until:state.value.until?0:now.value+seconds.value*1000,notified:false})
}
function next(){
  if(step.value<steps.value.length-1) return update({step:step.value+1,done:false})
  update({done:true,until:0,step:0})
  const nextDish=dishes.value.find(d=>!progress[d.id]?.done&&lines(d.steps).length)
  if(page.query.prep&&nextDish){
    current.value=nextDish.id
    toast('出锅啦，接下来做'+nextDish.name)
  }else if(active.value.length)current.value=active.value[0].id
  else back(mealMode.value?'home':'kitchen')
}
let timer
function tick(){
  now.value=Date.now()
  for(const item of dishes.value){
    const record=progress[item.id]
    if(record?.until && now.value>=record.until && !record.notified){
      record.notified=true
      persist()
      toast(item.name+' · 计时结束')
      // #ifdef MP-WEIXIN
      uni.vibrateShort({type:'light'})
      // #endif
    }
  }
}
onShow(()=>{
  // #ifdef MP-WEIXIN
  uni.setKeepScreenOn({keepScreenOn:true})
  // #endif
  clearInterval(timer)
  tick()
  timer=setInterval(tick,1000)
})
function stop(){
  clearInterval(timer)
  // #ifdef MP-WEIXIN
  uni.setKeepScreenOn({keepScreenOn:false})
  // #endif
}
onHide(stop)
onUnload(stop)
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload" :title="page.query.prep?'开始备餐':dish?.name||'做菜模式'" fallback="kitchen">
    <view v-if="dish" class="cooking">
      <view v-if="page.query.prep" class="h2 mb">{{dish.cook===me.id?'我来做':'这桌菜'}} · {{dishes.length}}</view>
      <view v-if="dishes.length>1 || page.query.prep" class="line wrap gap-xs mb">
        <button v-for="d in dishes" :key="d.id" class="chip" :class="{active:d.id===dish.id}" @tap="current=d.id">{{progress[d.id]?.done?'✓ ':''}}{{d.name}}</button>
      </view>
      <view v-if="avoid || dish.preference" class="warn mb cook-notes">
        <view v-if="avoid">忌口 · {{avoid}}</view>
        <view v-if="dish.preference">口味 · {{dish.preference}}</view>
      </view>
      <view class="hint">{{ingredients || '未填写用料'}}</view>
      <view class="line gap wrap mt">
        <picker :range="options" :value="durations.indexOf(seconds)" @change="seconds=durations[$event.detail.value]" v-if="!state.until">
          <view class="line gap-xs chip"><image :src="icon('clock')" class="small"/>{{seconds<60?seconds+' 秒':seconds/60+' 分钟'}}<image class="tiny" :src="icon('down')"/></view>
        </picker>
        <text v-else class="h2 liked">{{countdown(state.until)}}</text>
        <button class="link" @tap="toggleTimer">{{state.until?(state.until<=now?'知道了':'取消计时'):'开始计时'}}</button>
      </view>
      <view v-if="state.until" class="dim mt">请保持此页打开，以免错过提醒。</view>
      <button v-for="d in active" :key="d.id" class="link mt" @tap="current=d.id">{{d.name}} · {{countdown(progress[d.id].until)}}</button>
      <template v-if="steps.length">
        <view class="dim mt">步骤 {{step+1}} / {{steps.length}}</view>
        <view class="cook-step">{{steps[step]}}</view>
        <view v-if="steps[step+1]" class="dim mb">下一步 · {{steps[step+1]}}</view>
      </template>
      <view v-else class="mt">做法待补充</view>
      <view v-if="dish.note" class="hint mt">小贴士 · {{dish.note}}</view>
    </view>
    <view v-else class="empty">暂无可做的菜</view>
    <template #foot>
      <view v-if="dish" class="line gap cook-actions">
        <button class="secondary grow" :disabled="step===0" @tap="update({step:step-1,done:false})">上一步</button>
        <button class="primary grow" @tap="next">{{step+1>=steps.length?'出锅啦':'下一步'}}</button>
      </view>
    </template>
  </PageShell>
</template>
