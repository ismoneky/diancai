let origin = ''
let cloud = false
// #ifdef MP-WEIXIN
cloud = !!import.meta.env.VITE_CLOUD_ENV
if (!cloud) origin = import.meta.env.VITE_API_ORIGIN || 'http://127.0.0.1:3211'
// #endif

export const previewMode = false
export const selfHosted = !cloud
const covers = {}
export const coverURL = key => covers[key]
const key = origin.startsWith('https://') ? 'ss-session-'+origin : 'ss-session'
const networkError = () => Object.assign(new Error(origin.startsWith('https://')
  ? '餐桌暂时连不上，请稍后再试' : '本机服务未连接，请在项目目录执行 npm start'),{offline:true})

function post(url, data, token) {
  return new Promise((resolve,reject) => uni.request({
    url:origin+'/api/'+url, method:'POST', data, timeout:16000,
    header:{ 'content-type':'application/json', ...(token ? {authorization:'Bearer '+token} : {}) },
    success(res) {
      if (res.statusCode === 200 && res.data && typeof res.data === 'object') resolve(res.data)
      else if (res.statusCode>=500 && !res.data?.error) reject(networkError())
      else reject(Object.assign(new Error(res.data?.error || '餐桌暂时连不上，请稍后再试'),{status:res.statusCode}))
    },
    fail() { reject(networkError()) }
  }))
}
let session
async function login() {
  let code
  // #ifdef MP-WEIXIN
  if (origin.startsWith('https://')) {
    const result=await uni.login({provider:'weixin'})
    code=result.code
    if (!code) throw new Error('微信登录失败，请重新进入小程序')
  }
  // #endif
  const {token}=await post('session',{code})
  uni.setStorageSync(key,token)
  return token
}
async function authenticated(url,data,retry=true) {
  let token=uni.getStorageSync(key)
  if (!token) {
    if (!session) session=login().finally(()=>{ session=null })
    token=await session
  }
  try { return await post(url,data,token) }
  catch(err) {
    if (err.status!==401 || !retry) throw err
    if (uni.getStorageSync(key)===token) uni.removeStorageSync(key)
    return authenticated(url,data,false)
  }
}
export async function scanLogin() {
  // #ifdef MP-WEIXIN
  try {
    const {result}=await uni.scanCode({onlyFromCamera:true,scanType:['qrCode']})
    if (!/^sishi-login:[a-f0-9]{64}$/.test(result)) throw new Error('请扫描工作台登录二维码')
    const {confirm}=await uni.showModal({title:'允许电脑登录四时三餐？',content:'仅在自己的电脑上确认。登录后该浏览器将可以管理你的厨房。',confirmText:'确认登录',confirmColor:'#b84932'})
    if (!confirm) return
    await authenticated('confirm',{scan:result.slice(12)})
    uni.showToast({title:'已确认登录'})
  } catch (err) {
    if (!err.errMsg?.includes('cancel')) uni.showToast({title:err.message || '扫码失败，请重试',icon:'none'})
  }
  // #endif
}

export async function api(payload) {
  let result
  if (cloud) {
    // #ifdef MP-WEIXIN
    const response = await wx.cloud.callFunction({ name:'sishi', data:JSON.parse(JSON.stringify(payload)) })
    result = response.result
    // #endif
  } else {
    result = await authenticated('sishi',payload)
    for (const [id,path] of Object.entries(result.coverURLs || {})) covers[id]=origin+path
  }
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
