import { computed, reactive, ref } from 'vue'
import { api } from '@/api'
import { usePage } from './usePage'
import { k, e, me, confirm, toast, doIt, visit } from '@/stores'
import { onTable } from '@/utils/meeting'
import { finishOrdering } from '@/utils/navigation'

// 新写或联网获取的草稿只在打开编辑页时传递一次，做法和口味不写入分享地址。
let draft
export function editDraft(recipe, index) {
  draft = recipe
  visit('edit', { add:1, online:index })
}

const lines = str => (str || '').split('\n').map(line => line.trim()).filter(Boolean)

export function useRecipe(name) {
  const remote = ref(null)
  const form = reactive({ name:'', ingredients:'', steps:'', note:'', minutes:'' })
  const order = reactive({ cook:false, bring:false, allowSave:false, preference:'' })
  const { page, reload, top } = usePage(name, async query => {
    if ((query.add || query.dish) && !e.value) throw new Error('请先选择一次小聚')
    if (query.from && query.from !== k.value.id && query.add) {
      const result = await api({ op:'recipes', room:query.from })
      remote.value = result.recipes.find(item => item.id === query.recipe)
      if (!remote.value) throw new Error('这道菜已从对方厨房移除')
      order.cook = true
    }
    const wish = k.value.wishes.find(item => item.id === query.wish)
    if (wish) {
      form.name = wish.name
      order.preference = (wish.note || '').slice(0, 60)
    }
    let source = recipe.value
    if (query.recipe || query.dish || name !== 'edit') {
      if (!source) throw new Error('这道菜已移除，请返回重新选择')
    } else if (query.add && !query.wish) {
      source = draft
      draft = null
      if (!source && query.online !== undefined) {
        const result = await api({ op:'lookup', room:k.value.id, meal:e.value.id, index:Number(query.online) })
        source = result.recipe
      }
    }
    if (source) Object.assign(form, source, { minutes:source.minutes || '' })
  })
  const dish = computed(() => !!page.query.dish)
  const adding = computed(() => !!page.query.add)
  const other = computed(() => !!page.query.from && page.query.from !== k.value.id)
  const recipe = computed(() => {
    if (remote.value) return remote.value
    if (dish.value) return e.value?.dishes.find(item => item.id === page.query.dish)
    return k.value.recipes.find(item => item.id === page.query.recipe)
  })
  const steps = computed(() => lines(recipe.value?.steps))
  const ingredients = computed(() => lines(recipe.value?.ingredients))
  function source() {
    const url = (recipe.value || form).sourceUrl
    if (url) uni.setClipboardData({ data:url })
  }
  async function add() {
    const match=onTable(e.value,form.name)
    if(match){
      if(!match.selected)return toast('这次不做，请联系发起人')
      if(match.fans.includes(me.value.id))return toast('你点过这道菜了')
      if(!await confirm('菜单里已有'+match.name,'只增加想吃人数，保留原口味、用料和掌勺人。','想吃'))return
      if(await doIt('fan',{dish:match.id}))finishOrdering(k.value.id,e.value.id)
      return
    }
    const payload = { ...order }
    if (page.query.from) Object.assign(payload, { from:page.query.from, recipeId:page.query.recipe })
    else payload.data = form
    if (await doIt('addDish', payload, '已加菜')) finishOrdering(k.value.id, e.value.id)
  }
  return { page, reload, top, r:recipe, form, order, dish, adding, other, steps, ingredients, source, add }
}
