<script setup>
import { ref } from 'vue'
import { onLoad, onShow, onHide, onUnload, onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { previewMode, e, member, art, icon, fullDate, nav, shareParams, toast } from '@/stores'
import { api } from '@/api'
import ProfileFields from '@/components/ProfileFields.vue'
import { profileDraft, profileData, displayName } from '@/utils/profile'
import { go } from '@/utils/navigation'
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

// 联网请柬先独立打开，只有服务端确认身份后才进入原有小聚页面。
const ticket=ref(null)
const status=ref('')
const name=ref('')
const profile=ref(null)
const avatars=ref([])
let prepared=false
const busy=ref(false)
const error=ref('')
let timer, active=false
async function checkInvitation(submit=false) {
  if (!ticket.value || busy.value || !active) return
  if (previewMode) { error.value='这封请柬需要联网版才能打开';return }
  if (profile.value?.reading) return
  const label=profile.value ? displayName(profile.value) : name.value.trim()
  if (submit && !label) return toast('请留下你的称呼')
  clearTimeout(timer)
  error.value=''
  busy.value=true
  try {
    const payload={...ticket.value,op:submit?'requestSeat':'guestCard'}
    if (submit) {
      payload.name=label
      if (profile.value) payload.profile=profileData(profile.value)
    }
    const result=await api(payload)
    if (!active) return
    status.value=result.status
    if (result.status==='admitted') {
      const {room,meal}=ticket.value
      go(result.member?'invitation':'dinner',{room,meal},true)
      return
    }
    card.value=result.card
    if (result.status==='new' && !prepared) {
      prepared=true
      if (result.profile?.needsProfile) {
        profile.value=profileDraft(result.profile)
        avatars.value=result.avatars
      } else name.value=result.name || ''
    }
    if (result.status==='pending') {
      profile.value=null
      timer=setTimeout(()=>checkInvitation(),12000)
    }
  } catch(err) {
    if (submit) toast(err.message || '暂时没能送达，请再试一次')
    else error.value=err.message || '暂时打不开请柬'
  } finally {busy.value=false}
}
onShow(()=>{ active=true; checkInvitation() })
function pause() {active=false;clearTimeout(timer)}
onHide(pause)
onUnload(pause)

// 单机请柬不加载收件人的厨房，也不写入本机的赴约名单。
onLoad(query => {
  if (query.room && query.meal) {
    ticket.value={room:query.room,meal:query.meal,pass:query.pass}
    return
  }
  draft.value = query.draft === '1' && !query.card
  if (draft.value) {
    // 联网时只分享需要校验身份的原请柬。
    if (!previewMode) return
    const meal = e.value
    if (meal && meal.stage !== 'done') card.value = invitationCard(meal, member(meal.host).name)
  } else card.value = readCard(query.card)
})

onShareAppMessage(() => {
  const c = card.value
  if (ticket.value || !c) return shareParams('home')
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
    <view v-if="ticket && (error || status==='declined' || status==='admitted' || !card)" class="empty">
      <image class="large-icon" :src="icon('letter')"/>
      <view>{{error || (status==='declined'?'这次没约上，下次再聚吧。':'正在打开请柬…')}}</view>
      <button v-if="error && !previewMode" class="secondary" @tap="checkInvitation()">重试</button>
      <button v-if="error || status==='declined'" class="link" @tap="nav('home')">回到首页</button>
    </view>
    <template v-else-if="card">
      <view class="postcard open-letter">
        <image class="postcard-cover" :src="art(card.theme)" mode="aspectFill"/>
        <view class="postcard-body">
          <view class="postcard-host">{{card.host}} 敬邀</view>
          <view class="h2 serif">{{card.title}}</view>
          <view class="center gap-xs"><image class="small" :src="icon('clock')"/>{{fullDate(card.date)}}　{{card.time}}</view>
          <view v-if="!ticket" class="center gap-xs mt"><image class="small" :src="icon('pin')"/><text user-select>{{card.place}}</text></view>
          <view class="postcard-sign center"><image class="ico" :src="icon('logo')"/>四时有味，三餐有约</view>
        </view>
      </view>
      <view v-if="ticket && status==='pending'" class="guest-reply">
        <view class="h3">等{{card.host}}确认</view>
        <view class="dim mt">稍后也可以在「小聚」里查看。</view>
        <view class="line gap mt">
          <button class="quiet grow" @tap="nav('gatherings')">我的小聚</button>
          <button class="primary grow" :disabled="busy" @tap="checkInvitation()">查看进度</button>
        </view>
      </view>
      <view v-else-if="ticket" class="guest-reply">
        <ProfileFields v-if="profile" :form="profile" :avatars="avatars"/>
        <template v-else>
          <view class="h3">怎么称呼你？</view>
          <input class="field mt" v-model="name" placeholder="留个朋友认得的名字" maxlength="15" confirm-type="done" />
        </template>
        <view class="dim mt">只参加这次小聚。发起人确认后，就能看到地点和菜单。</view>
        <button class="primary full mt" :disabled="busy || profile?.reading" @tap="checkInvitation(true)">我想赴约</button>
      </view>
      <template v-else-if="draft">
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
.guest-reply { margin:24px 2px 0; }
.guest-reply .dim { line-height:1.65; }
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
