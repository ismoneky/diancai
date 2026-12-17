<script setup>
import {ref,computed,onMounted} from 'vue'
import {ElMessage} from 'element-plus'
import {Search,FolderChecked,Close} from '@element-plus/icons-vue'
import {state as s,command,face,confirmAction} from './state'

const users=ref([])
const rooms=ref([])
const group=ref('users')
const q=ref('')
const backups=ref({snapshots:[]})
const saving=ref(false)
const edit=ref(JSON.parse(JSON.stringify(s.config)))
const category=ref('')
const themes={home:'等你回家',garden:'老友相聚',hotpot:'围炉小聚',birthday:'生日快乐',moon:'月下团圆'}
const list=computed(()=>(group.value==='users'?users.value:rooms.value).filter(r=>[r.name,r.id].some(v=>v.includes(q.value.trim()))))
const stats=computed(()=>[['用户',users.value.length],['家庭厨房',rooms.value.length],
  ['私房食谱',rooms.value.reduce((n,r)=>n+r.recipes,0)],['公共菜谱',s.config.recipes.length]])
async function load() {
  const data=await command('overview')
  if (data) {users.value=data.users;rooms.value=data.kitchens}
}
onMounted(async()=>{
  if (s.page==='overview') {
    await load()
    backups.value=await command('history') || backups.value
  }
})
async function status(row) {
  const label=row.disabled?'恢复':'停用'
  if (!await confirmAction(label+'「'+(row.name || row.id)+'」？',row.disabled?'恢复对应用途和访问权限。':'暂时限制访问，已保存的数据会保留。',label)) return
  if (await command('status',{id:row.id,disabled:!row.disabled},'状态已更新')) {
    if (row.id===s.kitchen?.id || row.owner===s.me.id) await command('init',{room:''})
    await load()
  }
}
function toggle(name,v) {
  const values=edit.value[name]
  if (values.includes(v)) {
    if (values.length===1) return ElMessage.warning('至少保留一个选项')
    values.splice(values.indexOf(v),1)
  } else values.push(v)
}
function addCategory(){
  const v=category.value.trim()
  if (v && !edit.value.categories.includes(v)) edit.value.categories.push(v)
  category.value=''
}
async function save() {
  addCategory()
  saving.value=true
  const {recipes,...data}=edit.value
  const result=await command('settings',{data},'设置已保存')
  if (result) edit.value.rev=result.config.rev
  saving.value=false
}
async function backup(){
  saving.value=true
  backups.value=await command('backup',{},'本机备份已完成') || backups.value
  saving.value=false
}
const displayTime=name=>name?new Date(name.slice(0,11)+name.slice(11,19).replaceAll('-',':')+'Z').toLocaleString('zh-CN',{hour12:false}):'暂无记录'
</script>
<template>
  <template v-if="s.page==='overview'">
    <section class="titlebar"><h1>数据与账号</h1><el-button :icon="FolderChecked" :loading="saving" @click="backup">立即备份</el-button></section>
    <div class="stats">
      <div v-for="[name,count] in stats" :key="name" class="panel"><span class="muted">{{name}}</span><strong>{{count}}</strong></div>
    </div>
    <div class="panel backups">
      <b>数据备份</b>
      <span>最近本机备份　{{displayTime(backups.snapshots[0])}}</span>
      <span>异地备份　{{backups.remote || '暂无成功记录'}}</span>
      <small>包含数据库、头像、菜谱封面和回忆照片。本机保留最近 3 份，异地任务在服务器配置。</small>
    </div>
    <div class="filters">
      <div class="chips"><button :class="{selected:group==='users'}" @click="group='users'">用户管理</button><button :class="{selected:group==='rooms'}" @click="group='rooms'">厨房管理</button></div>
      <el-input v-model="q" :prefix-icon="Search" clearable placeholder="搜索名称或 ID" style="max-width:256px"/>
    </div>
    <div class="panel">
      <div v-for="row in list" :key="row.id" class="row line">
        <img v-if="group==='users'" :src="face(row.avatar)" alt="" class="avatar">
        <div class="grow clip"><b>{{row.name || '未设置昵称'}}</b><small>{{row.id}}</small>
          <small v-if="group==='users'">{{row.wechatBound?'微信已绑定':'未绑定微信'}}<template v-if="row.lastLoginAt"> · 上次登录 {{new Date(row.lastLoginAt).toLocaleString('zh-CN')}}</template></small>
        </div>
        <span class="muted">{{row.count}}{{group==='users'?' 个厨房':' 位成员'}}</span>
        <span class="status" :class="{off:row.disabled}">{{row.disabled?'已停用':'正常'}}</span>
        <button class="link" :disabled="row.id===s.me.id" @click="status(row)">{{row.disabled?'恢复':'停用'}}</button>
      </div>
      <p v-if="!list.length">没有匹配的记录</p>
    </div>
  </template>
  <template v-else>
    <section class="titlebar"><h1>平台设置</h1><el-button type="primary" :loading="saving" @click="save">保存设置</el-button></section>
    <section class="panel config">
      <h3>菜品分类</h3><p class="muted">移除分类后，已有菜谱保留原来的分类。</p>
      <div class="row wrap">
        <button v-for="item in edit.categories" :key="item" class="chip row" @click="toggle('categories',item)">{{item}}<el-icon><Close/></el-icon></button>
        <el-input v-model="category" placeholder="新分类" style="width:116px" maxlength="12" @keyup.enter="addCategory"/>
        <button class="link" @click="addCategory">添加</button>
      </div>
      <h3>默认头像</h3><p class="muted">点击启用或停用。已选中的第一张是新用户的默认头像。</p>
      <div class="row wrap">
        <button v-for="i in 9" :key="i" class="select-art" :aria-pressed="edit.avatars.includes(i-1)" @click="toggle('avatars',i-1)">
          <img :src="face(i-1)" :alt="'头像 '+i" class="avatar"><small v-if="edit.avatars[0]===i-1">默认</small>
        </button>
      </div>
      <h3>请柬主题</h3><p class="muted">停用只影响新请柬，旧请柬保持原样。</p>
      <div class="row wrap">
        <button v-for="(name,id) in themes" :key="id" class="select-art" :aria-pressed="edit.themes.includes(id)" @click="toggle('themes',id)">
          <img :src="'/static/art/'+id+'.jpg'" :alt="name" class="event-art"><small>{{name}}</small>
        </button>
      </div>
      <h3>系统设置</h3>
      <label class="row line"><span class="grow">允许创建家庭厨房</span><el-switch v-model="edit.allowCreate"/></label>
      <label class="row line"><span class="grow">联网菜谱来源 · HowToCook</span><el-switch v-model="edit.online"/></label>
      <label class="form">小程序首页公告<el-input v-model="edit.notice" maxlength="100" placeholder="留空时不展示公告"/></label>
    </section>
  </template>
</template>
