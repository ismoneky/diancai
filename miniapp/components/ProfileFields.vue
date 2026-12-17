<script setup>
import { ref } from 'vue'
import { backend, selfHosted } from '@/api'
import { face, toast } from '@/utils/display'

const props=defineProps({form:{type:Object,required:true},avatars:Array})
const wechat=selfHosted && backend.startsWith('https://')
const showFaces=ref(!wechat)
const showAlias=ref(!!props.form.nickname)
function preset(i){
  if (props.form.reading) return
  Object.assign(props.form,{avatar:i,preview:'',avatarData:''})
}
// #ifdef MP-WEIXIN
async function choose(event){
  const path=event.detail?.avatarUrl
  if (!path || props.form.reading) return
  props.form.reading=true
  try {
    const {tempFilePath}=await wx.compressImage({src:path,quality:82,compressedWidth:384})
    const data=wx.getFileSystemManager().readFileSync(tempFilePath,'base64')
    if (!data || data.length>700000) throw new Error()
    Object.assign(props.form,{preview:path,avatarData:data})
    showFaces.value=false
  } catch { toast('头像没能读取，请换张图片') }
  finally { props.form.reading=false }
}
function nickname(event) {
  if (typeof event.detail?.value==='string') props.form.wxNickname=event.detail.value
}
function review(event) {
  if (event.detail?.pass===false) {
    props.form.wxNickname=''
    toast('请换个昵称')
  }
}
// #endif
</script>

<template>
  <view class="identity-fields">
    <!-- #ifdef MP-WEIXIN -->
    <view v-if="wechat" class="line spread avatar-picker">
      <button class="line gap wx-avatar" open-type="chooseAvatar" @chooseavatar="choose">
        <image class="avatar" mode="aspectFill" :src="form.preview || face(form.avatar)" />
        <text>{{form.reading?'正在读取…':'选择头像'}}</text>
      </button>
      <button class="link" @tap="showFaces=!showFaces">{{showFaces?'收起':'用插画'}}</button>
    </view>
    <!-- #endif -->
    <view v-if="showFaces" class="line wrap gap-xs face-options">
      <button v-for="i in (avatars || [0,1,2,3,4,5,6,7,8])" :key="i" class="face-choice center"
        :class="{picked:!form.preview && form.avatar===i}" :aria-label="'头像 '+(i+1)" @tap="preset(i)">
        <image class="avatar" :src="face(i)"/>
      </button>
    </view>
    <!-- #ifdef MP-WEIXIN -->
    <template v-if="wechat">
      <view class="label spread">昵称<button v-if="!showAlias" class="link" @tap="showAlias=true">另取称呼</button></view>
      <input class="field wx-nickname" type="nickname" :value="form.wxNickname" maxlength="15"
        placeholder="用微信昵称，也可以自己填" @input="nickname" @blur="nickname" @nicknamereview="review"/>
    </template>
    <!-- #endif -->
    <template v-if="!wechat || showAlias">
      <view class="label">{{wechat?'朋友怎么叫你？':'怎么称呼你？'}}</view>
      <input class="field display-name" :value="form.nickname" maxlength="15" @input="form.nickname=$event.detail.value"
        :placeholder="wechat?'留空就用上面的昵称':'留个朋友认得的名字'"/>
    </template>
  </view>
</template>

<style>
.avatar-picker { margin:12px 0; }
.avatar-picker .avatar { width:52px; height:52px; }
.avatar-picker .wx-avatar { border-radius:28px; padding-right:10px; font-size:15px; color:var(--accent-ink); }
.identity-fields .link { color:var(--accent-ink); font-size:14px; font-weight:400; }
.identity-fields .face-options { margin:10px auto; max-width:268px; justify-content:center; gap:8px; }
</style>
