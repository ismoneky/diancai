<script setup>
import PageShell from '@/components/PageShell.vue'
import WantButton from '@/components/WantButton.vue'
import { onTable } from '@/utils/meeting'
import { returnToDinner } from '@/utils/navigation'
import { s, k, e, me, joining, doIt, dishByline, open, visit, openWish, toast, confirm, icon, photo } from '@/stores'
import { computed, ref } from 'vue'
import { usePage } from '@/composables/usePage'
import { api } from '@/api'
import { editDraft } from '@/composables/useRecipe'

defineOptions({ inheritAttrs:false })

const tab = ref('here')
const query = ref('')
const remote = ref([])
const room = ref('')
const rooms = computed(() => s.rooms.filter(i => i.id !== k.value.id && i.role !== 'friend'))
const tabs=computed(()=>[['here',k.value.guest?'可点的菜':'本厨房'],['net','联网找菜'],['wish','许愿池'],['other','带道菜']].filter(([id])=>{
  if(id==='wish')return !k.value.guest
  if(id==='net')return s.settings.online!==false
  if(id==='other')return rooms.value.length>0
  return true
}))
const selected=computed(()=>e.value?.dishes.filter(d=>d.selected&&d.fans.includes(me.value.id)).length || 0)
function quick(item){
  open('quickOrder',{recipe:item,from:tab.value==='other'?room.value:k.value.id})
}
const results=ref(null)
const loading=ref(false)
const recipes=computed(()=>(tab.value==='other'?remote.value:k.value.recipes)
  .filter(t=>(t.name+t.ingredients).includes(query.value.trim())))
const candidates=computed(()=>k.value.wishes.filter(w=>w.name.includes(query.value.trim())))
const rows=computed(()=>recipes.value.map(item=>({item,dish:onTable(e.value,item.name)})))
function review(recipe, from) {
  const dish=onTable(e.value,recipe.name)
  if(dish) return visit('recipe',{dish:dish.id})
  if(k.value.guest && from===k.value.id) return quick(recipe)
  visit('recipe', { recipe:recipe.id, from, add:1 })
}
function manual(name = '') { editDraft({ name }) }
function chooseTab(id){
  tab.value=id
  query.value=''
  results.value=null
  if (id==='other' && rooms.value.length) loadRoom(rooms.value[0].id)
}
async function loadRoom(id) {
  room.value=id
  remote.value=[]
  try {
    const res=await api({op:'recipes',room:id})
    if (room.value===id) remote.value=res.recipes
  } catch(err) {toast(err.message)}
}
async function search(keyword){
  if (loading.value) return
  if (!keyword.trim()) return toast('请输入菜名')
  query.value=keyword
  loading.value=true
  try {
    const res=await api({op:'search',room:k.value.id,meal:e.value.id,q:keyword})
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
    const result=await api({op:'lookup',room:k.value.id,meal:e.value.id,index:item.id})
    recipe=result.recipe
  } catch(err) {
    uni.hideLoading()
    if (page.active && await confirm('暂时查不到菜谱','可先写菜名，再补做法。','手写菜名')) manual(item.name)
    return
  } finally {uni.hideLoading();loading.value=false}
  if (page.active) editDraft(recipe, item.id)
}

const { page, reload, top } = usePage('search')
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload" title="想吃点什么">
    <view class="line add-tabs">
      <button v-for="t in tabs" :key="t[0]" class="tab" :class="{current:t[0]===tab}" @tap="chooseTab(t[0])">{{t[1]}}</button>
    </view>
    <template v-if="tab==='other'">
      <view class="hint mt">做法随菜分享，是否允许收录由你决定。</view>
      <view class="line gap-xs wrap mt">
        <button v-for="b in rooms" :key="b.id" class="compact" :class="b.id===room?'primary':'quiet'" @tap="loadRoom(b.id)">{{b.name}}</button>
      </view>
      <view v-if="!rooms.length" class="dim mt">还没有其他可带菜的厨房。</view>
    </template>
    <view class="line gap searchbar mt">
      <image class="ico" :src="icon('search')"/>
      <input class="grow" v-model="query" :placeholder="tab==='net'?'菜名，如可乐鸡翅':'找一道菜'" confirm-type="search" @confirm="tab==='net' && search(query)"/>
      <button v-if="tab==='net'" class="link" @tap="search(query)">搜索</button>
    </view>
    <template v-if="tab==='net'">
      <view class="dim">菜谱来自 HowToCook，仅用于本次小聚。</view>
      <view v-if="!results" class="line gap wrap mt">
        <button v-for="item in ['鸡翅','土豆','鱼','豆腐']" :key="item" class="secondary compact" @tap="search(item)">{{item}}</button>
      </view>
      <button v-for="item in results" :key="item.id" class="spread row full" @tap="lookup(item)">
        {{item.name}}<text class="link">取菜谱</text>
      </button>
      <view v-if="results && !results.length" class="hint mt">没找到，换个词或手写菜名。</view>
    </template>
    <template v-else-if="tab==='wish'">
      <button v-for="w in candidates" :key="w.id" class="row spread full" @tap="openWish(w)">
        <view class="grow">{{w.name}}<view class="dim">{{w.note}}</view></view><text class="dim">{{w.fans.length}} 人想吃</text>
        <image class="ico" :src="icon('plus')"/>
      </button>
      <view v-if="!candidates.length" class="dim mt">暂无相关愿望</view>
    </template>
    <template v-else>
      <view v-for="row in rows" :key="row.item.id" class="row spread full order-row">
        <button class="line gap grow" @tap="review(row.item,tab==='other'?room:k.id)">
          <image :src="photo(row.item.image)" mode="aspectFill" class="thumb"/>
          <view class="grow">
            <view>{{row.item.name}}</view>
            <view class="dim truncate" v-if="row.dish">{{row.dish.selected?dishByline(row.dish):'这次不做'}}</view>
            <view v-else-if="k.guest && tab==='here'" class="truncate dim">{{row.item.minutes?row.item.minutes+' 分钟':row.item.category}}</view>
            <view v-else class="truncate dim">{{row.item.minutes?row.item.minutes+' 分钟 · ':''}}{{row.item.ingredients.split('\n').join(' · ')}}</view>
          </view>
        </button>
        <button class="order-add center" v-if="!row.dish" :aria-label="'点'+row.item.name" @tap="quick(row.item)"><image class="ico" :src="icon('plus')"/></button>
        <WantButton v-else-if="row.dish.selected && joining && e.stage==='open'" :name="row.dish.name"
          :active="row.dish.fans.includes(me.id)" @toggle="doIt('fan',{dish:row.dish.id})"/>
      </view>
      <view v-if="!recipes.length && s.settings.online===false" class="dim mt">没找到，换个词或手写菜名。</view>
      <button v-else-if="!recipes.length" class="link mt" @tap="tab='net';query && search(query)">联网找菜</button>
    </template>
    <template #foot>
      <view class="spread" v-if="e">
        <button class="link" @tap="manual(query)">手写菜名</button>
        <button class="primary compact grow" @tap="returnToDinner(k.id,e.id)">已选 {{selected}} 道 · 看菜单</button>
      </view>
    </template>
  </PageShell>
</template>
