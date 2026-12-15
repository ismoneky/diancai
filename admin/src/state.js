import {reactive} from 'vue'
import {ElMessage,ElMessageBox} from 'element-plus'

export const state=reactive({
  me:null, kitchen:null, rooms:[], platform:false, config:{}, covers:[], urls:{}, local:false, page:'recipes'
})
export const face=avatar=>'/static/art/face'+(avatar || 0)+'.jpg'
export const photo=image=>state.urls[image] || (image && !image.startsWith('cover-') ? '/static/food/'+image+'.jpg' : '/static/icons/bowl.svg')
export const confirmAction=(title,content,confirmButtonText='确定')=>ElMessageBox.confirm(content,title,{
  confirmButtonText,cancelButtonText:'取消',distinguishCancelAndClose:false
}).then(()=>true,()=>false)
export async function request(endpoint,payload={},token) {
  const response=await fetch('/api/'+endpoint,{
    method:'POST',headers:{'Content-Type':'application/json','X-Sishi':'web',...(token?{Authorization:'Bearer '+token}:{})},
    body:JSON.stringify(payload)
  })
  const data=await response.json().catch(()=>({error:'后台服务未连接，请检查 npm start'}))
  if (response.status===401) state.me=null
  if (!response.ok || data.error) throw new Error(data.error || '暂时无法处理，请稍后再试')
  return data
}
export async function command(op,params={},message='') {
  try {
    const current=state.kitchen?.id
    const data=await request('admin',{room:current,op,...params})
    if (op!=='init' && current!==state.kitchen?.id) return null
    Object.assign(state.urls,data.coverURLs)
    for (const field of ['me','rooms','kitchen','platform','config','covers']) if (field in data) state[field]=data[field]
    if (message) ElMessage.success(message)
    return data
  } catch(err) {
    ElMessage.error(err.message)
    return null
  }
}
