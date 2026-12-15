<script setup>
import {ref,computed} from 'vue'
import {Search,Plus,Upload,Clock,Grid,List,EditPen,ArrowDown,ArrowRight} from '@element-plus/icons-vue'
import {ElMessage} from 'element-plus'
import {state as s,photo,command} from './state'
import RecipeEditor from './RecipeEditor.vue'
const props=defineProps({library:Boolean})
const q=ref('')
const category=ref('')
const grid=ref(true)
const editor=ref(null)
const importer=ref('')
const batch=ref('')
const query=ref('')
const results=ref(null)
const pending=ref(false)
const recipes=computed(()=>props.library?s.config.recipes:s.kitchen.recipes)
const categories=computed(()=>Array.from(new Set([...s.config.categories,...recipes.value.map(r=>r.category || '未分类')])))
const filtered=computed(()=>recipes.value.filter(r=>
  (!category.value || category.value===(r.category || '未分类')) &&
  (r.name+r.ingredients).toLowerCase().includes(q.value.toLowerCase().trim())))
const importItems=computed(()=>importer.value==='公共菜谱'?s.config.recipes.filter(r=>r.name.includes(query.value.trim())):results.value)
function reset(){
  q.value=''
  category.value=''
}
function openImport(name) {
  batch.value=''
  query.value=''
  results.value=null
  importer.value=name
}
async function importBatch() {
  const items=batch.value.split('\n').filter(l=>l.trim()).map(line=>{
    const [name,minutes,ingredients='',steps='']=line.split(/\t|\|/).map(t=>t.trim())
    return {name,minutes,ingredients:ingredients.replace(/[;；]/g,'\n'),steps:steps.replace(/[;；]/g,'\n')}
  })
  if (!items.length || items.length>60) return ElMessage.warning('每次可导入 1 到 60 道菜')
  pending.value=true
  const result=await command('batchRecipes',{items},'已录入 '+items.length+' 道菜')
  pending.value=false
  if (result) {importer.value='';reset()}
}
async function search(){
  if (!query.value.trim() || pending.value) return
  pending.value=true
  const data=await command('search',{q:query.value})
  pending.value=false
  if (data) results.value=data.items
}
async function take(item) {
  if (pending.value) return
  let data=item
  if (importer.value==='联网找菜') {
    pending.value=true
    const result=await command('lookup',{index:item.id})
    pending.value=false
    if (!result) return
    data=result.recipe
  }
  const {id,rev,...recipe}=data
  if (!s.config.categories.includes(recipe.category)) recipe.category=''
  importer.value=''
  editor.value.edit(recipe)
}
</script>
<template>
  <section class="titlebar">
    <div class="row"><h1>{{library?'公共菜谱':'私房食谱'}}</h1><span class="quantity">{{recipes.length}} 道菜</span></div>
    <div class="row tools">
      <el-dropdown v-if="!library" trigger="click" @command="openImport">
        <el-button :icon="Upload">导入菜谱<el-icon class="el-icon--right"><ArrowDown/></el-icon></el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="批量录入">批量录入</el-dropdown-item>
            <el-dropdown-item command="公共菜谱">从公共菜谱导入</el-dropdown-item>
            <el-dropdown-item v-if="s.config.online" command="联网找菜">联网找菜</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-button type="primary" :icon="Plus" @click="editor.edit()">写菜谱</el-button>
    </div>
  </section>
  <p v-if="library" class="muted">新厨房可以选用这组菜谱，修改不会覆盖已收录的私房食谱。</p>
  <section class="filters">
    <div class="chips">
      <button v-for="item in ['',...categories]" :key="item" :class="{selected:category===item}" @click="category=item">{{item || '全部'}}</button>
    </div>
    <div class="row finder">
      <el-input v-model="q" :prefix-icon="Search" placeholder="搜索菜名或食材" clearable/>
      <div class="row mode">
        <button class="icon-btn" aria-label="网格视图" :class="{selected:grid}" @click="grid=true"><el-icon><Grid/></el-icon></button>
        <button class="icon-btn" aria-label="列表视图" :class="{selected:!grid}" @click="grid=false"><el-icon><List/></el-icon></button>
      </div>
    </div>
  </section>
  <div class="recipes" :class="{list:!grid}">
    <button class="recipe" v-for="r in filtered" :key="r.id" @click="editor.edit(r)">
      <div class="picture"><img :src="photo(r.image)" :class="{placeholder:!r.image}" alt=""></div>
      <div class="caption">
        <h3 class="clip">{{r.name}}</h3>
        <div class="meta row">
          <span>{{r.category || '未分类'}}</span><i></i><el-icon><Clock/></el-icon>{{r.minutes ? r.minutes+' 分钟' : '时间待补充'}}
        </div>
        <el-icon class="edit"><EditPen/></el-icon>
      </div>
    </button>
  </div>
  <div v-if="!filtered.length" class="empty">
    <img src="/static/icons/bowl.svg" alt="">
    <p>{{recipes.length?'没有找到这道菜':'还没有菜谱，写下第一道拿手菜吧。'}}</p>
    <button v-if="recipes.length" class="link" @click="reset">清空筛选</button>
  </div>
  <RecipeEditor ref="editor" :library="library" @saved="reset"/>
  <el-dialog :model-value="!!importer" @close="importer=''" :title="importer" width="min(540px,92%)" :close-on-click-modal="false">
    <template v-if="importer==='批量录入'">
      <p>从表格复制菜名、分钟、用料、做法四列，或用竖线分列。每行一道菜，用分号分隔多条用料和步骤。只填菜名也可以。</p>
      <el-input type="textarea" v-model="batch" :rows="8" placeholder="糖醋小排 | 40 | 排骨 500g；糖 20g | 焯水；小火慢炖&#10;清蒸鲈鱼 | 20 | 鲈鱼 1条；姜 3片 | 蒸熟后淋油"/>
      <small>每次最多 60 道，有重名或错误时整批不写入。</small>
    </template>
    <template v-else>
      <div class="row">
        <el-input v-model="query" :prefix-icon="Search" clearable placeholder="输入菜名" @keyup.enter="search"/>
        <el-button v-if="importer==='联网找菜'" type="primary" :loading="pending" @click="search">搜索</el-button>
      </div>
      <p class="muted">{{importer==='联网找菜'?'来源为 HowToCook。':''}}先查看和调整做法，保存后才会收进当前厨房。</p>
      <div class="choices">
        <button class="line row" v-for="r in importItems" :key="r.id" @click="take(r)" :disabled="pending">
          <img v-if="r.image" :src="photo(r.image)" class="thumb" alt=""><span class="grow clip">{{r.name}}</span>
          <span class="muted">{{r.category}}</span><el-icon><ArrowRight/></el-icon>
        </button>
        <p v-if="importItems && !importItems.length">未找到菜谱</p>
      </div>
    </template>
    <template #footer v-if="importer==='批量录入'">
      <el-button @click="importer=''">取消</el-button>
      <el-button type="primary" :loading="pending" @click="importBatch">批量保存</el-button>
    </template>
  </el-dialog>
</template>
