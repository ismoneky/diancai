<script setup>
import { computed,ref,reactive,onMounted,onUnmounted } from 'vue'
import { s,k,e,me,owner,family,top,open,close,doIt,toast,confirm,icon,photo,member,openWish } from '../store'
import { api } from '../api'
import Sheet from './Sheet.vue'
const {type,data}=top.value
const r=data.r || {}
const dish=!!data.dish
const adding=!!data.add
const other=adding && !!data.from && data.from!==k.value.id
const editable=dish ? e.value?.stage!=='done' && (owner.value || r.author===me.value.id) : family.value
const removable=(!dish && family.value) || (dish && e.value?.stage==='open' && (family.value || (r.author===me.value.id && r.fans.every(u=>u===me.value.id))))
const title={addDish:'想吃点什么',recipe:adding?'点这道菜':'查看菜谱',editRecipe:adding?'加到这顿饭':dish?'编辑本次菜谱':r.id?'编辑菜谱':'写菜谱',cook:r.name}
const form=reactive({ name:'',ingredients:'',steps:'',note:'',...r,minutes:r.minutes || '' })
const tab=ref(data.tab || 'here')
const query=ref(data.q || '')
const remote=ref([])
const room=ref('')
const rooms=s.rooms.filter(i=>i.id!==k.value.id && i.role!=='friend')
const tabs=[['here','本厨房'],['net','联网找菜'],['wish','许愿池'],['other','带道菜'],['write','手写']]
const results=ref(null)
const loading=ref(false)
const step=ref(0)
const lines = str=>(str || '').split('\n').map(v=>v.trim()).filter(Boolean)
const steps=lines(r.steps)
const ingredients=lines(r.ingredients)
const bring=ref(false)
const cook=ref(other)
const allowSave=ref(false)
const preference=ref((data.preference || '').slice(0,60))
const recipes=computed(()=>(tab.value==='other'?remote.value:k.value.recipes)
  .filter(t=>(t.name+t.ingredients).includes(query.value.trim())))
const candidates=computed(()=>k.value.wishes.filter(w=>w.name.includes(query.value.trim())))
function review(recipe,from=k.value.id,preference=''){
  data.q=query.value
  open('recipe',{r:recipe,from,preference,add:true})
}
function manual(name='',preference=''){
  open('editRecipe',{r:{name},add:true,preference})
}
function chooseTab(id){
  if (id==='write') return manual(query.value)
  tab.value=id
  data.tab=id
  query.value=''
  results.value=null
  if (id==='other' && rooms.length) loadRoom(rooms[0].id)
}
async function loadRoom(id) {
  room.value=id
  data.room=id
  remote.value=[]
  try {
    const res=await api({op:'recipes',room:id})
    if (room.value===id) remote.value=res.recipes
  } catch(err) {toast(err.message)}
}
async function search(keyword){
  if (loading.value) return
  if (!keyword.trim()) return toast('先写下想吃的菜名吧')
  query.value=keyword
  data.q=keyword
  loading.value=true
  try {
    const res=await api({op:'search',room:k.value.id,q:keyword})
    results.value=res.items
  } catch(err){ toast(err.message) }
  finally { loading.value=false }
}
async function lookup(item) {
  if (loading.value) return
  loading.value=true
  uni.showLoading({title:'正在取菜谱',mask:true})
  let recipe
  try {
    const result=await api({op:'lookup',room:k.value.id,index:item.id})
    recipe=result.recipe
  } catch(err) {
    uni.hideLoading()
    if (await confirm('暂时取不到这份菜谱','可以先记下菜名，稍后再补做法。','手写菜名')) manual(item.name)
    return
  } finally {uni.hideLoading();loading.value=false}
  if (top.value?.data===data) open('editRecipe',{r:recipe,add:true})
}
async function save(){
  let op='saveRecipe'
  let p={data:form,recipeId:r.id,rev:r.rev}
  if (adding) {
    op='addDish'
    p={cook:cook.value,bring:bring.value,allowSave:allowSave.value,preference:preference.value}
    if (data.from) Object.assign(p,{from:data.from,recipeId:r.id})
    else p.data=form
  } else if (dish) {
    op='editDish'
    p.dish=r.id
  }
  if (await doIt(op,p,adding?'已加到这顿饭':'菜谱已保存')) close(true)
}
async function remove(){
  if (!await confirm('移除这道菜？',dish?'会同时更新这顿饭的采购清单。':'已经点过这道菜的菜单里会保留原做法。','移除')) return
  if (await doIt(dish?'removeDish':'deleteRecipe',{dish:r.id,recipeId:r.id})) close(true)
}
function source(){ if (r.sourceUrl) uni.setClipboardData({data:r.sourceUrl}) }
onMounted(()=>{
  if (type==='addDish'){
    if (tab.value==='other' && rooms.length) loadRoom(data.room || rooms[0].id)
    else if (tab.value==='net' && query.value) search(query.value)
  }
  // #ifdef MP-WEIXIN
  if (type==='cook') uni.setKeepScreenOn({keepScreenOn:true})
  // #endif
})
onUnmounted(()=>{
  // #ifdef MP-WEIXIN
  if (type==='cook') uni.setKeepScreenOn({keepScreenOn:false})
  // #endif
})
</script>

<template>
  <Sheet :title="title[type]" wide>
    <template v-if="type==='addDish'">
      <view class="line add-tabs">
        <button v-for="t in tabs" :key="t[0]" class="tab" :class="{current:t[0]===tab}" @tap="chooseTab(t[0])">{{t[1]}}</button>
      </view>
      <template v-if="tab==='other'">
        <view class="hint mt">可以从你管理的其他厨房带菜来。做法会随菜分享给这桌人，是否允许对方收录由你决定。</view>
        <view class="line gap-xs wrap mt">
          <button v-for="b in rooms" :key="b.id" class="compact" :class="b.id===room?'primary':'quiet'" @tap="loadRoom(b.id)">{{b.name}}</button>
        </view>
        <view v-if="!rooms.length" class="dim mt">还没有其他可带菜的厨房。</view>
      </template>
      <view class="line gap searchbar mt">
        <image class="ico" :src="icon('search')"/>
        <input class="grow" v-model="query" :placeholder="tab==='net'?'想吃什么？试试 可乐鸡翅':'找一道菜'" confirm-type="search" @confirm="tab==='net' && search(query)"/>
        <button v-if="tab==='net'" class="link" @tap="search(query)">搜索</button>
      </view>
      <template v-if="tab==='net'">
        <view class="dim">输入菜名，从 HowToCook 查找做法。选好的菜只加到这顿饭里。</view>
        <view v-if="!results" class="line gap wrap mt">
          <button v-for="item in ['鸡翅','土豆','鱼','豆腐']" :key="item" class="secondary compact" @tap="search(item)">{{item}}</button>
        </view>
        <button v-for="item in results" :key="item.id" class="spread row full" @tap="lookup(item)">
          {{item.name}}<text class="link">取菜谱</text>
        </button>
        <view v-if="results && !results.length" class="hint mt">没找到，试试少输几个字，或直接手写。</view>
      </template>
      <template v-else-if="tab==='wish'">
        <button v-for="w in candidates" :key="w.id" class="row spread full" @tap="openWish(w)">
          <view class="grow">{{w.name}}<view class="dim">{{w.note}}</view></view><text class="dim">{{w.fans.length}} 人想吃</text>
          <image class="ico" :src="icon('plus')"/>
        </button>
        <view v-if="!candidates.length" class="dim mt">暂无相关愿望</view>
      </template>
      <template v-else>
        <button v-for="item in recipes" :key="item.id" class="row spread full" @tap="review(item,tab==='other'?room:k.id)">
          <image :src="photo(item.image)" mode="aspectFill" class="thumb"/>
          <view class="grow">{{item.name}}<view class="truncate dim">{{item.minutes?item.minutes+' 分钟 · ':''}}{{item.ingredients.split('\n').join(' · ')}}</view></view>
          <image class="ico" :src="icon('plus')"/>
        </button>
        <button v-if="!recipes.length" class="link mt" @tap="tab='net';data.tab='net';query && search(query)">没找到，试试联网找菜</button>
      </template>
    </template>
    <template v-if="type==='editRecipe'">
      <view class="hint" v-if="dish || adding">这份做法只用于这顿饭，不会自动收进厨房。</view>
      <view class="line gap">
        <view class="grow"><view class="label">菜名</view>
          <input class="field" v-model="form.name" maxlength="32" placeholder="想吃的菜"/></view>
        <view style="width:95px"><view class="label">用时</view>
          <input class="field" v-model="form.minutes" maxlength="3" type="number" placeholder="分钟"/></view>
      </view>
      <view class="label">用料 <text class="dim"> 每行一种，带上用量便于合并采购</text></view>
      <textarea class="field long" v-model="form.ingredients" maxlength="1800" placeholder="如 番茄 2个"/>
      <view class="label">做法 <text class="dim"> 每行一步，之后也可以补充</text></view>
      <textarea class="field longer" v-model="form.steps" maxlength="4000" placeholder="写下你熟悉的做法"/>
      <view class="label">小贴士</view>
      <textarea class="field" v-model="form.note" maxlength="500" placeholder="掌勺时要注意些什么？"/>
    </template>
    <template v-if="type==='recipe'">
      <image v-if="r.image" class="recipe-art" :src="photo(r.image)" mode="aspectFill"/>
      <view class="spread wrap"><view class="h2">{{r.name}}</view>
        <text v-if="r.minutes" class="tag">{{r.minutes}} 分钟</text>
      </view>
      <view v-if="dish" class="dim mt">{{member(r.author).name}} 点的菜 {{r.from?'· 来自 '+r.from:''}}</view>
      <view v-if="r.preference" class="hint mt">{{r.preference}}</view>
      <view class="label">用料</view>
      <view class="line wrap gap-xs">
        <text v-for="(v,i) in ingredients" :key="i" class="ingredient">{{v}}</text>
        <text v-if="!ingredients.length" class="dim">还没写用料</text>
      </view>
      <view class="label">做法</view>
      <view v-for="(v,i) in steps" :key="i" class="step line gap">
        <text class="badge center">{{i+1}}</text><text class="grow">{{v}}</text>
      </view>
      <view v-if="!steps.length" class="dim">做法待补充</view>
      <view class="hint mt" v-if="r.note">{{r.note}}</view>
    </template>
    <button v-if="r.source && type!=='cook'" class="link mt" @tap="source">来源 {{r.source}} · 复制原文链接</button>
    <template v-if="adding">
      <view class="label">这次的口味</view>
      <input class="field" v-model="preference" maxlength="60" placeholder="比如，少放辣，不加香菜"/>
      <button class="toggle line gap" @tap="cook=!cook"><view class="box center" :class="{on:cook}">{{cook?'✓':''}}</view>这道菜我来做</button>
      <button v-if="cook" class="toggle line gap" @tap="bring=!bring"><view class="box center" :class="{on:bring}">{{bring?'✓':''}}</view>食材我自带</button>
      <button v-if="other" class="toggle line gap" @tap="allowSave=!allowSave"><view class="box center" :class="{on:allowSave}">{{allowSave?'✓':''}}</view>允许对方厨房创建人收录</button>
    </template>
    <template v-if="type==='recipe' && !adding">
      <view v-if="dish && !r.shareable" class="dim mt">带菜人未开放收录</view>
      <view v-if="dish && r.collected" class="dim mt">已收进厨房</view>
      <view class="spread mt wrap">
        <button class="link" v-if="dish && owner && r.shareable && !r.collected" @tap="open('collect',{d:r})">收进厨房</button>
        <button class="text-action danger" v-if="removable" @tap="remove">移除这道菜</button>
      </view>
    </template>
    <template v-if="type==='cook'">
      <view class="hint">{{ingredients.join(' · ') || '未填写用料'}}</view>
      <view class="dim mt">步骤 {{step+1}} / {{steps.length}}</view>
      <view class="cook-step">{{steps[step]}}</view>
      <view class="dim">{{r.preference || r.note}}</view>
    </template>
    <template #foot>
      <view v-if="type==='recipe' && !adding" class="line gap">
        <button v-if="editable" class="secondary grow" @tap="open('editRecipe',{r,dish})">编辑菜谱</button>
        <button v-if="steps.length" class="primary grow" @tap="open('cook',{r})">开始做菜</button>
        <button v-else-if="!editable" class="quiet grow" @tap="close()">知道了</button>
      </view>
      <view v-if="type==='cook'" class="line gap">
        <button class="secondary grow" :disabled="step===0" @tap="step--">上一步</button>
        <button class="primary grow" @tap="step+1===steps.length?close():step++">{{step+1===steps.length?'出锅啦':'下一步'}}</button>
      </view>
      <button v-if="adding || type==='editRecipe'" class="primary full" :disabled="s.busy" @tap="save">{{adding?'加到这顿饭':'保存菜谱'}}</button>
      <button v-if="type==='addDish'" class="secondary full" @tap="manual(query)">手写一道菜</button>
    </template>
  </Sheet>
</template>
