import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const root=fileURLToPath(new URL('.',import.meta.url))
const backend='http://127.0.0.1:3211'
export default defineConfig({
  root, base:'/admin/', plugins:[vue({template:{transformAssetUrls:false}})],
  server:{host:'127.0.0.1',port:5189,proxy:{'/api':backend,'/static':backend,'/covers':backend,'/photos':backend}},
  build:{outDir:'../dist/admin',emptyOutDir:true}
})
