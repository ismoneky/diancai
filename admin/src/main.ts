import {createApp} from 'vue'
import {ElButton,ElCheckbox,ElDialog,ElDrawer,ElDropdown,ElDropdownItem,ElDropdownMenu,ElIcon,
  ElInput,ElOption,ElSelect,ElSwitch} from 'element-plus'
import 'element-plus/dist/index.css'
import '../../shared/brush.css'
import './style.css'
import App from './App.vue'

const app=createApp(App)
for (const component of [ElButton,ElCheckbox,ElDialog,ElDrawer,ElDropdown,ElDropdownItem,ElDropdownMenu,ElIcon,
  ElInput,ElOption,ElSelect,ElSwitch]) {
  if (!component.name) throw new Error('Element Plus 组件缺少名称')
  app.component(component.name, component)
}
app.mount('#app')
