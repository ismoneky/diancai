let origin = ''
let cloud = false
let unknownVersion = false
// #ifdef MP-WEIXIN
cloud = !!import.meta.env.VITE_CLOUD_ENV
if (!cloud) {
  const prod = import.meta.env.VITE_API_ORIGIN
  const test = import.meta.env.VITE_TEST_API_ORIGIN
  if (prod?.startsWith('https://') || test) {
    // 同一份微信包会从体验版转为正式版，运行时才知道该连哪个服务。
    let version
    try { version = wx.getAccountInfoSync().miniProgram.envVersion } catch { /* 旧基础库 */ }
    if (test && (version === 'develop' || version === 'trial')) origin = test
    else if (prod && version === 'release') origin = prod
    else unknownVersion = true
  } else {
    origin = prod || 'http://127.0.0.1:3211'
  }
}
// #endif

export const previewMode = false
export const selfHosted = !cloud
export const backend = cloud ? import.meta.env.VITE_CLOUD_ENV : (origin.startsWith('https://') ? origin : 'local')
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
    try { code=(await uni.login({provider:'weixin'})).code } catch { /* 保留原页面供重试 */ }
    if (!code) throw new Error('微信登录失败，请重试')
  }
  // #endif
  const {token}=await post('session',{code})
  if (!token || typeof token!=='string') throw new Error('登录失败，请重试')
  uni.setStorageSync(key,token)
  return token
}
async function authenticated(url,data,retry=true) {
  if (unknownVersion) throw new Error('无法识别小程序版本，请更新微信后重试')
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

export function choosePhoto(source) {
  // #ifdef H5
  // 在点击手势内直接打开浏览器文件选择器。预览复用读取结果，不保留临时对象 URL。
  return new Promise((resolve,reject)=>{
    const picker=document.createElement('input')
    picker.type='file'
    picker.accept='image/jpeg,image/png'
    if (source==='camera') picker.setAttribute('capture','environment')
    picker.oncancel=()=>resolve(null)
    picker.onchange=()=>{
      const file=picker.files[0]
      if (!file) return resolve(null)
      if (file.size>5800000) return reject(new Error('请选一张小于 5 MB 的照片'))
      const reader=new FileReader()
      reader.onload=()=>{
        const image=reader.result.split(',')[1]
        resolve(source?{image,preview:reader.result}:image)
      }
      reader.onerror=()=>reject(new Error('无法读取照片'))
      reader.readAsDataURL(file)
    }
    picker.click()
  })
  // #endif
  // #ifdef MP-WEIXIN
  return new Promise((resolve,reject) => uni.chooseImage({
    count:1, sizeType:['compressed'], sourceType:source?[source]:['album','camera'],
    fail:err=> /cancel/.test(err.errMsg) ? resolve(null) : reject(new Error('无法打开照片，请检查访问权限')),
    async success(res) {
      try {
        const path = res.tempFilePaths[0]
        const {tempFilePath} = await wx.compressImage({src:path,quality:65,compressedWidth:1080})
        const data = wx.getFileSystemManager().readFileSync(tempFilePath,'base64')
        if (data.length > 900000) throw new Error('照片过大，请换一张较小的照片')
        resolve(source?{image:data,preview:path}:data)
      } catch(e) { reject(e) }
    }
  }))
  // #endif
}

export const photoURL = url => url?.startsWith('/') ? origin + url : url
