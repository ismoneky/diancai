import {ref,onUnmounted} from 'vue'
import {api,photoURL,previewMode} from '@/api'
import {s,k,toast} from '@/stores'

// 两个相册共用临时地址处理。换用户、换厨房或翻页后，旧请求不能写回照片。
export function usePhotos(command) {
  const photos=ref({}),pending=ref(false),error=ref(false)
  let task,version=0,retried=false
  function reset(initial={}) {
    version++
    task=null
    retried=false
    photos.value=initial
    pending.value=error.value=false
  }
  onUnmounted(()=>reset())

  function load() {
    if (task) return task
    if (s.offline) return
    const current=version
    pending.value=true
    error.value=false
    task=api({room:k.value.id,...command()}).then(result=>{
      if (version!==current) return
      const entries=Object.entries(result.photos).filter(([,url])=>url)
      photos.value=Object.fromEntries(entries.map(([key,url])=>[key,photoURL(url)]))
      return true
    }).catch(()=>{
      if (version!==current) return
      photos.value={}
      error.value=true
    }).finally(()=>{
      if (version===current) { pending.value=false;task=null }
    })
    return task
  }
  function recover() {
    if (previewMode || retried) { error.value=true;return }
    retried=true
    return load()
  }
  async function preview(key) {
    // 重启也会使尚未过期的签名失效。打开大图时按当前权限取址，不重传原图。
    const current=version
    if (!previewMode && !await load()) return
    if (current!==version) return
    const byIndex=typeof key==='number'
    const urls=byIndex ? Object.values(photos.value) : [photos.value[key]]
    const url=urls[byIndex ? key : 0]
    if (!url) return toast('照片已不可用')
    uni.previewImage({current:url,urls})
  }
  return {photos,pending,error,reset,load,recover,preview}
}
