<script setup>
import PageShell from '@/components/PageShell.vue'
import { usePage } from '@/composables/usePage'
import { s, k, e, me, visit, doIt, themes, nowDate, face, art, confirm, toast, previewMode } from '@/stores'
import { ref, reactive, computed } from 'vue'
import { back } from '@/utils/navigation'
import MeetingFields from '@/components/MeetingFields.vue'
import { meetingInfo, packMessage, suggestTitle } from '@/utils/meeting'

defineOptions({ inheritAttrs:false })

const editing = ref(null)
const canInvite = computed(()=>!editing.value || editing.value.host===me.value.id)
const f = reactive({ title:'', place:'', address:'', arrival:'', point:null, date:'', time:'18:30', message:themes.garden[1], invited:[], theme:'garden', scope:'private' })
const suggestion=computed(()=>suggestTitle(f))
const length=computed(()=>packMessage(f).length)
const { page, reload, top } = usePage('create', query => {
  if (query.meal) {
    const { title, place, date, time, message, invited, theme, scope } = e.value
    Object.assign(f, { title, place, date, time, ...meetingInfo(message), invited:[...invited], theme, scope })
    if(query.again){
      f.date=nowDate()
      f.scope='private'
      f.invited=Object.keys(k.value.members).filter(id=>id!==me.value.id && e.value.answers[id]==='yes')
      if(s.settings.themes && !s.settings.themes.includes(theme))selectTheme(s.settings.themes[0])
    }else editing.value=e.value
  } else {
    if (s.settings.themes && !s.settings.themes.includes(f.theme)) selectTheme(s.settings.themes[0])
    f.date = query.date || nowDate()
  }
})
const choices = computed(()=>Object.keys(themes).filter(key=>!s.settings.themes || s.settings.themes.includes(key) || key===editing.value?.theme))
const recipients = computed(() => Object.values(k.value.members).filter(m => m.id !== (editing.value?.host || me.value.id)))
const audiences={private:'自己选人',family:'只邀家人',friends:'全部亲友'}
const hints={private:'仅所选亲友可见，可稍后再邀。',family:'邀请创建人和家人。',friends:'厨房成员都可见、可赴约。'}
function toggle(uid) {
  const i=f.invited.indexOf(uid)
  if (i===-1) f.invited.push(uid)
  else f.invited.splice(i,1)
}
function selectTheme(theme){
  if (!f.message || f.message===themes[f.theme][1]) f.message=themes[theme][1]
  f.theme=theme
}
async function save() {
  if (!f.place.trim()) return toast('请填写或选择地点')
  if (length.value>160) return toast('请柬超出 '+(length.value-160)+' 字')
  const data={title:f.title.trim()||suggestion.value,place:f.place,date:f.date,time:f.time,
    message:packMessage(f),theme:f.theme}
  const original=editing.value
  const scopeChanged=original && f.scope!==original.scope
  const removed=original && original.invited.some(u=>!f.invited.includes(u))
  if (canInvite.value && (!original || scopeChanged || removed || original.invited.length!==f.invited.length)) {
    if ((scopeChanged || removed) && !await confirm('更改邀请范围？','新受邀人可查看菜单，移出的人将无法访问。')) return
    Object.assign(data,{scope:f.scope,invited:f.scope==='private'?f.invited:[]})
  }
  if (original) {
    for (const key of Object.keys(data)) if (data[key]===original[key]) delete data[key]
  }
  if (await doIt(original ? 'editMeal' : 'createMeal', { meal:original?.id || '', inviteRev:original?.inviteRev, data })) {
    if (editing.value) back()
    else visit('invitation', {}, true)
  }
}
</script>

<template>
  <page-meta :page-style="top ? 'overflow:hidden' : ''" />
  <PageShell :page="page" @retry="reload" :title="editing?'编辑请柬':'写张请柬'">
    <view class="label">请柬样式</view>
    <view class="theme-list">
      <button v-for="key in choices" :key="key" class="theme-choice" :class="{selected:key===f.theme}"
        :aria-pressed="key===f.theme" @tap="selectTheme(key)">
        <view class="theme-cover">
          <image :src="art(key)" mode="aspectFill"/>
          <view v-if="key===f.theme" class="theme-check center" aria-hidden="true"/>
        </view>
        {{themes[key][0]}}
      </button>
    </view>
    <view v-if="page.query.again" class="hint mt">沿用上次的地点和赴约人，请确认日期和名单。</view>
    <view class="line gap">
      <view class="grow"><view class="label">哪一天</view><picker mode="date" :value="f.date" @change="f.date=$event.detail.value"><view class="field">{{f.date}}</view></picker></view>
      <view class="grow"><view class="label">几点开饭</view><picker mode="time" :value="f.time" @change="f.time=$event.detail.value"><view class="field">{{f.time}}</view></picker></view>
    </view>
    <MeetingFields :form="f"/>
    <view class="label">标题 <text class="dim">留空自动起名</text></view>
    <input class="field" v-model="f.title" maxlength="30" :placeholder="suggestion"/>
    <template v-if="canInvite">
      <view class="label">{{previewMode?'想邀请谁':'厨房里邀请谁'}}</view>
      <view class="line gap-xs">
        <button class="grow compact" v-for="(title,key) in audiences" :key="key" :class="f.scope===key?'primary':'quiet'" @tap="f.scope=key">{{title}}</button>
      </view>
      <view class="dim mt">{{hints[f.scope]}}</view>
      <view class="line wrap gap-xs mt" v-if="f.scope==='private'">
        <button v-for="m in recipients" :key="m.id" class="line invitee" :class="{picked:f.invited.includes(m.id)}" @tap="toggle(m.id)">
          <image :src="face(m.avatar)" class="avatar"/>{{m.name}}{{f.invited.includes(m.id)?' ✓':''}}
        </button>
      </view>
      <view v-if="!previewMode" class="dim mt">生成请柬后也能邀请来宾，等你确认再入席。标题会展示给收件人。</view>
    </template>
    <view class="label">想对大家说</view>
    <!-- 隐藏页面时保留表单值，卸载输入框，避免 H5 恢复页面时测量已移除的元素。 -->
    <textarea v-if="page.active" class="field" v-model="f.message" maxlength="160"/>
    <view class="dim mt" :class="{danger:length>160}">邀请语和地点详情 {{length}} / 160</view>
    <template #foot>
      <button class="primary full" :disabled="s.busy" @tap="save">{{editing?'保存':'生成请柬'}}</button>
    </template>
  </PageShell>
</template>
