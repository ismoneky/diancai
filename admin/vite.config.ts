import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

const root=fileURLToPath(new URL('.',import.meta.url))
const shared = fileURLToPath(new URL('../shared', import.meta.url))
export default defineConfig(({ mode }) => {
  const backend = loadEnv(mode, root, 'ADMIN_').ADMIN_PROXY_TARGET || 'http://127.0.0.1:3211'
  return {
    root, base: '/admin/',
    plugins: [vue({ template: { transformAssetUrls: false } })],
    server: {
      fs: { allow: [root, shared] },
      host: '127.0.0.1', port: 5189,
      proxy: { '/api': backend, '/static': backend, '/covers': backend, '/photos': backend }
    },
    build: { outDir: 'dist', emptyOutDir: true }
  }
})
