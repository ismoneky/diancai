let origin = ''
let cloud = false
// #ifdef MP-WEIXIN
cloud = !!import.meta.env.VITE_CLOUD_ENV
if (!cloud) origin = import.meta.env.VITE_API_ORIGIN || 'http://127.0.0.1:3211'
// #endif

function post(url, data, token) {
  return new Promise((resolve,reject) => uni.request({
    url:origin+'/api/'+url, method:'POST', data, timeout:16000,
    header:{ 'content-type':'application/json', ...(token ? {authorization:'Bearer '+token} : {}) },
    success(res) {
      if (res.statusCode === 200 && res.data && typeof res.data === 'object') resolve(res.data)
      else reject(new Error(res.data?.error || '餐桌暂时连不上，请稍后再试'))
    },
    fail() { reject(new Error('连接失败，请检查网络再试')) }
  }))
}
let session
async function localToken() {
  const saved = uni.getStorageSync('ss-session')
  if (saved) return saved
  if (!session) session = post('session',{}).then(res => {
    uni.setStorageSync('ss-session',res.token)
    return res.token
  }).finally(()=>{ session = null })
  return session
}

export async function api(payload) {
  let result
  if (cloud) {
    // #ifdef MP-WEIXIN
    const response = await wx.cloud.callFunction({ name:'sishi', data:JSON.parse(JSON.stringify(payload)) })
    result = response.result
    // #endif
  } else result = await post('sishi',payload,await localToken())
  if (!result || result.error) throw new Error(result?.error || '无法读取餐桌，请稍后重试')
  return result
}

export function choosePhoto() {
  return new Promise((resolve,reject) => uni.chooseImage({
    count:1, sizeType:['compressed'],
    fail:()=>resolve(null),
    async success(res) {
      try {
        const path = res.tempFilePaths[0]
        // #ifdef H5
        const file = res.tempFiles[0]
        if (file.size > 5800000) throw new Error('请选一张小于 5 MB 的照片')
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result.split(',')[1])
        reader.onerror = () => reject(new Error('无法读取照片'))
        reader.readAsDataURL(file)
        // #endif
        // #ifdef MP-WEIXIN
        const {tempFilePath} = await wx.compressImage({src:path,quality:65,compressedWidth:1080})
        const data = wx.getFileSystemManager().readFileSync(tempFilePath,'base64')
        if (data.length > 900000) throw new Error('照片过大，请换一张较小的照片')
        resolve(data)
        // #endif
      } catch(e) { reject(e) }
    }
  }))
}

export const photoURL = url => url?.startsWith('/') ? origin + url : url
