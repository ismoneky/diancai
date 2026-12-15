<script setup>
import {ref} from 'vue'
import {ElMessage} from 'element-plus'
import {Picture,Delete} from '@element-plus/icons-vue'
import {state as s,photo,command,confirmAction} from './state'
const props=defineProps({library:Boolean,meal:String})
const emit=defineEmits(['saved'])
const visible=ref(false)
const form=ref({})
const saving=ref(false)
const preview=ref('')
const reader=ref(false)
const gallery=ref(false)
const input=ref(null)
function edit(data={}) {
  form.value={name:'',category:'',minutes:'',ingredients:'',steps:'',note:'',image:'',...data}
  preview.value=''
  gallery.value=false
  visible.value=true
}
defineExpose({edit})
function choose(image) {
  form.value.image=image
  preview.value=''
  gallery.value=false
}
function upload(e) {
  const file=e.target.files[0]
  e.target.value=''
  if (!file) return
  if (!['image/jpeg','image/png'].includes(file.type) || file.size>6*1024*1024) return ElMessage.warning('请选择 6 MB 以内的 JPG 或 PNG')
  const read=new FileReader()
  const original=form.value
  reader.value=true
  read.onload=()=>{ if (original===form.value) preview.value=read.result }
  read.onerror=()=>ElMessage.error('无法读取图片')
  read.onloadend=()=>{reader.value=false}
  read.readAsDataURL(file)
}
async function save() {
  const {id,rev,...data}=form.value
  if (!data.name.trim()) return ElMessage.warning('请填写菜名')
  if (saving.value || reader.value) return
  saving.value=true
  const op=props.meal?'editDish':props.library?'savePublic':'saveRecipe'
  const result=await command(op,{
    recipeId:id,rev,data,meal:props.meal,dish:props.meal?id:undefined,imageData:preview.value.split(',')[1]
  },'菜谱已保存')
  saving.value=false
  if (result) {visible.value=false;emit('saved',result)}
}
async function remove() {
  const {name,id,rev}=form.value
  if (!await confirmAction('删除「'+name+'」？','已加入小聚的做法和其他厨房已保存的副本会保留。','删除')) return
  if (await command(props.library?'deletePublic':'deleteRecipe',{recipeId:id,rev},'已删除菜谱')) visible.value=false
}
</script>
<template>
  <el-drawer v-model="visible" :title="meal?'编辑这桌菜的做法':(form.id?'编辑':'写')+(library?'公共菜谱':'菜谱')" size="min(520px,100%)" :close-on-click-modal="false">
    <div class="form">
      <div v-if="!meal">
        <div class="row">
          <img :src="preview || photo(form.image)" class="thumb cover-preview" :class="{placeholder:!form.image && !preview}" alt="菜品封面">
          <div>
            <div class="row">
              <el-button :icon="Picture" @click="input.click()">上传图片</el-button>
              <button class="link" @click="gallery=!gallery">{{gallery?'收起':'从图库选'}}</button>
            </div>
            <small>支持 6 MB 以内的 JPG 或 PNG</small>
            <input type="file" hidden ref="input" accept="image/jpeg,image/png" @change="upload">
          </div>
        </div>
        <div class="gallery" v-if="gallery">
          <button v-for="item in s.covers" :key="item.image" @click="choose(item.image)" :title="item.name">
            <img :src="photo(item.image)" :alt="item.name">
          </button>
          <button @click="choose('')" class="link">无封面</button>
        </div>
      </div>
      <label>菜名<el-input v-model="form.name" maxlength="32" placeholder="例如，糖醋小排"/></label>
      <div class="row">
        <label v-if="!meal" class="grow">菜品分类
          <el-select v-model="form.category" clearable placeholder="选择分类">
            <el-option v-for="category in s.config.categories" :key="category" :value="category"/>
          </el-select>
        </label>
        <label class="grow">烹饪时间<el-input v-model="form.minutes" maxlength="3" inputmode="numeric" placeholder="选填"><template #suffix>分钟</template></el-input></label>
      </div>
      <label>用料 <small>每行一种，写明用量便于统计采购清单</small>
        <el-input v-model="form.ingredients" type="textarea" maxlength="1800" :rows="4" placeholder="排骨 500g&#10;生抽 15ml"/>
      </label>
      <label>做法<el-input v-model="form.steps" type="textarea" maxlength="4000" :rows="5" placeholder="每行写一步"/></label>
      <label>小贴士<el-input v-model="form.note" type="textarea" maxlength="500" :rows="2" placeholder="调味、火候，或家人的口味偏好"/></label>
      <a v-if="form.sourceUrl" :href="form.sourceUrl" target="_blank" rel="noreferrer" class="link">查看 {{form.source}} 原文 ↗</a>
    </div>
    <template #footer>
      <div class="row">
        <button v-if="form.id && !meal" class="link row" @click="remove"><el-icon><Delete/></el-icon>删除菜谱</button>
        <div class="grow"></div>
        <el-button @click="visible=false">取消</el-button><el-button type="primary" :loading="saving" :disabled="reader" @click="save">保存菜谱</el-button>
      </div>
    </template>
  </el-drawer>
</template>
