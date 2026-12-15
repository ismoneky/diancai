<script setup>
import { ref } from 'vue'
import { onLoad, onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { previewMode, e, member, art, icon, fullDate, nav, shareParams, toast } from '@/stores'
import { invitationCard, invitationText, cardPath, readCard } from '@/utils/invitation'

defineOptions({ inheritAttrs:false })

const draft = ref(false)
const card = ref(null)
const replies = [
  ['欣然赴约','好呀，留我一个位子！'],
  ['晚点确定','我看一下时间，晚点告诉你。'],
  ['这次不来','这次去不了啦，下次再约！']
]
const reply = ref(0)

// 来自微信的静态请柬独立展示。冷启动也不加载本机厨房，不写入本机的赴约名单。
onLoad(query => {
  draft.value = query.draft === '1' && !query.card
  if (draft.value) {
    // #ifdef MP-WEIXIN
    // 联网小程序只分享需要校验受邀身份的原请柬。
    if (!previewMode) return
    // #endif
    const meal = e.value
    if (meal && meal.stage !== 'done') card.value = invitationCard(meal, member(meal.host).name)
  } else card.value = readCard(query.card)
})

onShareAppMessage(() => {
  const c = card.value
  if (!c) return shareParams('home')
  return { title:c.host+' 邀你一起吃饭 · '+c.title, path:cardPath(c), imageUrl:art(c.theme) }
})

function copy() {
  const c = card.value
  uni.setClipboardData({
    data:draft.value ? invitationText(c) : '「'+c.title+'」'+replies[reply.value][1],
    showToast:false,
    success:() => toast(draft.value ? '请柬已复制' : '已复制，回微信粘贴给朋友吧'),
    fail:() => toast('复制失败，请稍后再试')
  })
}
</script>

<template>
  <PageShell :page="{name:'card'}" :title="draft?'分享请柬':'一封请柬'">
    <template v-if="card">
      <view class="postcard open-letter">
        <image class="postcard-cover" :src="art(card.theme)" mode="aspectFill"/>
        <view class="postcard-body">
          <view class="postcard-host">{{card.host}} 敬邀</view>
          <view class="h2 serif">{{card.title}}</view>
          <view class="center gap-xs"><image class="small" :src="icon('clock')"/>{{fullDate(card.date)}}　{{card.time}}</view>
          <view class="center gap-xs mt"><image class="small" :src="icon('pin')"/><text user-select>{{card.place}}</text></view>
          <view class="postcard-sign center"><image class="ico" :src="icon('logo')"/>四时有味，三餐有约</view>
        </view>
      </view>
      <template v-if="draft">
        <view class="dim mt">转发后卡片内容可见，修改和回复不会同步。</view>
        <view class="line gap postcard-actions">
          <button class="grow" :class="previewMode?'quiet':'primary'" @tap="copy">复制文字</button>
          <!-- #ifdef MP-WEIXIN -->
          <button class="primary grow" open-type="share"><image class="small white-ico" :src="icon('share')"/>发给朋友</button>
          <!-- #endif -->
        </view>
      </template>
      <template v-else>
        <view class="h3 reply-title">回个话</view>
        <view class="dim">演示请柬不会自动发送回复，复制后发给朋友吧。</view>
        <view class="line gap-xs mt">
          <button v-for="(item,i) in replies" :key="i" class="grow compact" :class="reply===i?'secondary':'quiet'"
            :aria-pressed="reply===i" @tap="reply=i">{{item[0]}}</button>
        </view>
        <view class="letter mt" user-select>{{replies[reply][1]}}</view>
        <button class="primary full postcard-actions" @tap="copy">复制回复</button>
      </template>
    </template>
    <view v-else class="empty">
      <image class="large-icon" :src="icon('letter')"/>
      请柬不完整，请朋友重新分享
      <button class="secondary" @tap="nav('home')">回到首页</button>
    </view>
  </PageShell>
</template>

<style>
.postcard { text-align:center; overflow:hidden; border-radius:18px; background:#fdf8f1; }
.postcard-cover { display:block; width:100%; height:clamp(140px,44vw,240px); }
.postcard-body { padding:20px 18px 16px; color:#49372f; }
.postcard-host { color:var(--accent-ink); font-weight:550; letter-spacing:1px; }
.postcard-body .h2 { margin:7px 0 19px; }
.postcard-sign { border-top:1px dashed #e5d9c7; margin-top:20px; padding-top:15px; gap:7px; font-size:13px; letter-spacing:2px; }
.reply-title { margin:24px 0 4px; }
.postcard-actions { margin-top:22px; }
@media (max-height:735px) {
  .postcard-cover { height:clamp(100px,18vh,135px); }
  .postcard-body { padding:12px; }
  .postcard-body .h2 { margin:4px 0 10px; }
  .postcard-body .mt { margin-top:6px; }
  .postcard-sign { margin-top:12px; padding-top:10px; }
  .reply-title,.postcard-actions { margin-top:14px; }
}
</style>
