import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'

export default defineConfig({
  plugins: [uni()],
  server: { port: 5188, proxy: {
    '/api': 'http://127.0.0.1:3211',
    '/photos': 'http://127.0.0.1:3211'
  } }
})
