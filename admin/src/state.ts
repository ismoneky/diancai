import {reactive} from 'vue'
import {ElMessage,ElMessageBox} from 'element-plus'

type User = { id: string; name: string; avatar: number | string }
type Room = { id: string; name: string; role: string }
interface Workspace {
  me: User | null
  kitchen: { id: string; name: string } | null
  rooms: Room[]
  platform: boolean
  config: Record<string, unknown>
  covers: { name: string; image: string }[]
  urls: Record<string, string>
  local: boolean
  page: string
}

export const state=reactive<Workspace>({
  me:null, kitchen:null, rooms:[], platform:false, config:{}, covers:[], urls:{}, local:false, page:'recipes'
})
export const face=(avatar: number | string)=>typeof avatar==='string'
  ? state.urls[avatar] || '/static/art/face0.jpg' : '/static/art/face'+(avatar || 0)+'.jpg'
export const photo=(image: string)=>state.urls[image] || (image && !image.startsWith('cover-') ? '/static/food/'+image+'.jpg' : '/static/icons/bowl.svg')
export const confirmAction=(title: string,content: string,confirmButtonText='确定')=>ElMessageBox.confirm(content,title,{
  confirmButtonText,cancelButtonText:'取消',distinguishCancelAndClose:false
}).then(()=>true,()=>false)
export async function request(endpoint: string,payload: object={},token?: string | null) {
  const response=await fetch('/api/'+endpoint,{
    method:'POST',headers:{'Content-Type':'application/json','X-Sishi':'web',...(token?{Authorization:'Bearer '+token}:{})},
    body:JSON.stringify(payload)
  })
  const data=await response.json().catch(()=>({error:'后台服务未连接，请检查 npm start'}))
  if (response.status===401) state.me=null
  if (!response.ok || data.error) throw new Error(data.error || '暂时无法处理，请稍后再试')
  return data
}
export async function command(op: string,params: object={},message='') {
  try {
    const current=state.kitchen?.id
    const data=await request('admin',{room:current,op,...params})
    if (op!=='init' && current!==state.kitchen?.id) return null
    Object.assign(state.urls,data.coverURLs)
    for (const field of ['me','rooms','kitchen','platform','config','covers'] as const) {
      if (field in data) Object.assign(state, { [field]: data[field] })
    }
    if (message) ElMessage.success(message)
    return data
  } catch(err) {
    ElMessage.error(err instanceof Error ? err.message : '暂时无法处理，请稍后再试')
    return null
  }
}
