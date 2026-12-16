<script setup>
import {ref,computed} from 'vue'
import {ElMessage,ElMessageBox} from 'element-plus'
import {CopyDocument,EditPen} from '@element-plus/icons-vue'
import {state as s,face,command,confirmAction} from './state'

const roles={owner:'创建人',family:'家人',friend:'好友'}
const group=ref('')
const members=computed(()=>Object.values(s.kitchen.members).filter(m=>!group.value || m.role===group.value))
async function change(m,role) {
  if (role===m.role) return
  const text=role==='remove'?'移除「'+m.name+'」后会解除待办分工并重置邀请码，过去的记录保留。':role==='family'?'家人可以维护私房菜谱、发起小聚和邀请成员。':'好友可查看亲友小聚，不能继续管理厨房。'
  if (await confirmAction('修改「'+m.name+'」的权限',text)) await command('member',{uid:m.id,role},'成员已更新')
}
async function copy(){
  const code=s.kitchen.id+'.'+s.kitchen.invite
  try {
    await navigator.clipboard.writeText(code)
    ElMessage.success('邀请码已复制，请发给想邀请的朋友')
  } catch {ElMessageBox.alert(code,'请复制邀请码')}
}
async function rotate(){
  if (await confirmAction('重置邀请码？','之前发出的厨房邀请码和邀请链接会立即失效。','重置')) await command('rotate',{},'已重置邀请码')
}
async function rename(){
  const inputValue=s.kitchen.name
  const result=await ElMessageBox.prompt('最多 16 个字','修改厨房名称',{inputValue,confirmButtonText:'保存',cancelButtonText:'取消'}).catch(()=>null)
  if (result) await command('rename',{name:result.value},'厨房已更名')
}
</script>
<template>
  <section class="titlebar">
    <div class="row"><h1>家人与好友</h1><span class="quantity">{{Object.keys(s.kitchen.members).length}} 人</span></div>
    <div class="row"><el-button @click="rotate">重置邀请码</el-button><el-button type="primary" :icon="CopyDocument" @click="copy">复制邀请码</el-button></div>
  </section>
  <div class="row room-name"><h3>{{s.kitchen.name}}</h3><button class="icon-btn" aria-label="修改厨房名称" @click="rename"><el-icon><EditPen/></el-icon></button></div>
  <div class="chips"><button v-for="(name,id) in {'':'全部',...roles}" :key="id" :class="{selected:group===id}" @click="group=id">{{name}}</button></div>
  <div class="panel members">
    <div class="line row" v-for="m in members" :key="m.id">
      <img :src="face(m.avatar)" class="avatar" alt="">
      <div class="grow clip"><b>{{m.name}}</b><small>{{m.taste || '未填写口味'}}{{m.avoid?' · 忌口 '+m.avoid:''}}</small></div>
      <template v-if="m.id!==s.me.id">
        <el-select :model-value="m.role" @change="role=>change(m,role)" style="width:92px" :aria-label="m.name+'的身份'">
          <el-option value="friend" label="好友"/><el-option value="family" label="家人"/>
        </el-select>
        <button class="link" @click="change(m,'remove')">移除</button>
      </template>
      <span class="muted" v-else>创建人 · 我</span>
    </div>
    <p v-if="!members.length" class="muted">还没有这一组成员</p>
  </div>
</template>
