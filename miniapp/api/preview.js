import previewStore from './preview-store'

const key='ss-device-preview-v1'
export const backend='preview'
export const previewMode=true
export const selfHosted=false
export const scanLogin=()=>{}
export const coverURL=()=>''
export const photoURL=path=>path
export const api=previewStore.createPreview({
  read:()=>uni.getStorageSync(key),
  write(value) {
    try { uni.setStorageSync(key,value) }
    catch { throw new Error('设备保存失败，请检查存储空间') }
  },
  storePhoto(tempFilePath) {
    return new Promise((resolve,reject)=>wx.getFileSystemManager().saveFile({
      tempFilePath,
      success:res=>resolve(res.savedFilePath),
      fail:()=>reject(new Error('照片未能保存到设备，请检查存储空间'))
    }))
  },
  deletePhoto(filePath) {
    // 只清理旧记录里的本地照片，清理失败不影响已保存的小聚。
    try { wx.getFileSystemManager().unlink({filePath,fail:()=>{}}) } catch {}
  }
})
export function choosePhoto(source) {
  return new Promise((resolve,reject)=>uni.chooseImage({
    count:1,sizeType:['compressed'],sourceType:source?[source]:['album','camera'],
    success(res){
      const path=res.tempFilePaths[0]
      resolve(source?{image:path,preview:path}:path)
    },
    fail:err=> /cancel/.test(err.errMsg) ? resolve(null) : reject(new Error('无法打开照片，请检查访问权限'))
  }))
}
