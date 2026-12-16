<script setup>
import {ref,computed} from 'vue'
import {ElMessageBox} from 'element-plus'
import {ArrowRight,Download} from '@element-plus/icons-vue'
import {state as s,photo,command,confirmAction} from './state'
import RecipeEditor from './RecipeEditor.vue'

const past=ref(false)
const meal=ref(null)
const visible=ref(false)
const editor=ref(null)
const stages={open:'点菜中',fixed:'已定菜单',done:'已结束'}
const scopes={friends:'亲友小聚',private:'专属邀约',family:'家人小聚'}
const rows=computed(()=>s.kitchen.events.filter(e=>(e.stage==='done')===past.value)
  .sort((a,b)=>(past.value?-1:1)*(a.date+a.time).localeCompare(b.date+b.time)))
const person=uid=>meal.value?.attendees?.[uid]?.name || meal.value?.guests?.[uid]?.name || s.kitchen.members[uid]?.name || '昔日好友'
const find=ref('')
const events=computed(()=>rows.value.filter(e=>[e.title,...e.menu.map(d=>d.name)].some(name=>name.includes(find.value.trim()))))
async function update(op,params) {
  const result=await command(op,{meal:meal.value?.id,...params})
  if (result?.meal) {
    meal.value=result.meal
    visible.value=true
  }
}
async function collect(d) {
  const result=await ElMessageBox.prompt('保存为独立的私房食谱，以后可单独修改。','收进厨房',{
    inputValue:d.name,confirmButtonText:'收录',cancelButtonText:'取消'
  }).catch(()=>null)
  if (result) await update('collect',{dish:d.id,name:result.value})
}
async function stage(next) {
  if (next==='done' && !await confirmAction('结束小聚？','结束后菜单将归入历史记录，不能再修改。','确认结束')) return
  await update('stage',{stage:next})
  if (meal.value.stage==='done') past.value=true
}
function csvCell(value){
  const text=String(value)
  return '"'+(/^\s*[=+@-]/.test(text)?"'":'')+text.replaceAll('"','""')+'"'
}
function download() {
  const lines=[['食材','用量','单位','采购人','用于','已采购'],...meal.value.list.map(item=>
    [item.name,item.amount || '',item.unit,person(item.owner),item.dishes.join('、'),item.done?'是':'否'])]
  const csv=lines.map(row=>row.map(csvCell).join(',')).join('\r\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'}))
  a.download=meal.value.date+'-'+meal.value.title+'-采购清单.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
</script>
<template>
  <section class="titlebar"><div class="row"><h1>小聚安排</h1><span class="quantity">{{rows.length}} 场</span></div></section>
  <div class="filters">
    <div class="chips"><button :class="{selected:!past}" @click="past=false">接下来的小聚</button><button :class="{selected:past}" @click="past=true">历史菜单</button></div>
    <el-input v-model="find" placeholder="搜索小聚或菜名" clearable style="max-width:240px"/>
  </div>
  <div class="panel">
    <button v-for="e in events" :key="e.id" class="line event row" @click="update('state',{meal:e.id})">
      <img :src="'/static/art/'+e.theme+'.jpg'" alt="" class="event-art">
      <div class="grow clip">
        <small>{{e.date}}　{{e.time}} · {{scopes[e.scope]}}</small><h3>{{e.title}}</h3>
        <div class="muted clip">{{e.people.length}} 人 · {{e.menu.map(d=>d.name).join('、') || '还没人点菜'}}</div>
      </div>
      <span class="status">{{stages[e.stage]}}</span><el-icon><ArrowRight/></el-icon>
    </button>
    <div v-if="!events.length" class="empty">没有找到对应的小聚</div>
  </div>
  <el-drawer v-model="visible" :title="meal?.title" size="min(620px,100%)">
    <template v-if="meal">
      <div class="muted">{{meal.date}}　{{meal.time}} · {{meal.place}}</div>
      <p>{{meal.message}}</p>
      <h3 class="subhead">这一桌的菜单</h3>
      <template v-for="dish in meal.dishes.filter(d=>d.selected)" :key="dish.id">
        <div class="line row">
          <img :src="photo(dish.image)" alt="" class="thumb">
          <div class="grow clip"><b>{{dish.name}}</b><small>{{person(dish.author)}} 点的菜</small></div>
          <button v-if="meal.stage!=='done'" class="link" @click="editor.edit(dish)">编辑</button>
          <button v-if="dish.shareable && !dish.collected" class="link" @click="collect(dish)">收进厨房</button>
          <small v-if="dish.collected">已收录</small>
        </div>
        <details><summary>查看做法</summary><p class="instructions">{{[dish.ingredients,dish.steps,dish.note].filter(Boolean).join('\n\n') || '暂未填写'}}</p></details>
      </template>
      <div class="row subhead"><h3 class="grow">采购清单</h3><el-button :icon="Download" :disabled="!meal.list.length" @click="download">导出采购清单</el-button></div>
      <div v-for="item in meal.list" :key="item.key" class="row">
        <el-checkbox :model-value="item.done" :disabled="meal.stage==='done' || meal.answers[s.me.id]!=='yes'" @change="done=>update('purchase',{key:item.key,done})">{{item.name}}</el-checkbox>
        <span class="grow">{{item.amount || ''}}{{item.unit}}</span><small>{{person(item.owner)}}</small>
      </div>
      <p v-if="!meal.list.length" class="muted">暂无待采购的食材</p>
      <RecipeEditor :meal="meal.id" ref="editor" @saved="result=>meal=result.meal"/>
    </template>
    <template #footer v-if="meal && meal.stage!=='done'">
      <el-button v-if="meal.stage==='fixed'" @click="stage('open')">重新开放点菜</el-button>
      <el-button v-if="meal.stage==='fixed'" type="primary" @click="stage('done')">结束小聚</el-button>
      <el-button v-else type="primary" @click="stage('fixed')">定下菜单</el-button>
    </template>
  </el-drawer>
</template>
