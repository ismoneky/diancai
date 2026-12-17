import { readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import previewBundle from './scripts/bundle-preview'
import bundleCloud from './scripts/bundle-cloud'

// 即使工程根目录装了 npm 依赖，HBuilderX 也要加载与内置编译器配套的插件。
const compiler = createRequire(resolve(process.env.UNI_CLI_CONTEXT || __dirname, 'package.json'))
const { defineConfig, loadEnv } = compiler('vite')
const { default: uni } = compiler('@dcloudio/vite-plugin-uni')

export default defineConfig(({ mode }) => {
  const root = process.env.UNI_INPUT_DIR || __dirname
  const env = loadEnv(mode, root, ['WX_APPID', 'WX_PREVIEW', 'VITE_'])
  // 仅无后端的微信包默认使用设备存储。真实服务连接失败时不会切换到单机数据。
  const preview = process.env.UNI_PLATFORM === 'mp-weixin' && env.WX_PREVIEW !== '0'
    && !env.VITE_API_ORIGIN && !env.VITE_TEST_API_ORIGIN && !env.VITE_CLOUD_ENV
  return {
    envDir: root,
    resolve: {
      alias: { 'sishi-transport': resolve(root, preview ? 'api/preview.js' : 'api/live.js') }
    },
    plugins: [
      uni(),
      preview && previewBundle(root,compiler('esbuild')),
      {
        name: 'sishi-weixin-cloud',
        enforce: 'post',
        apply: 'build',
        buildStart() {
          if (process.env.UNI_PLATFORM !== 'mp-weixin' || !env.VITE_CLOUD_ENV) return
          for (const source of [resolve(root, 'cloudfunctions/sishi'), resolve(root, '../server/src/domain')]) {
            for (const file of readdirSync(source)) {
              if (/\.(js|json)$/.test(file)) this.addWatchFile(resolve(source, file))
            }
          }
        },
        writeBundle({ dir }) {
          if (process.env.UNI_PLATFORM === 'mp-weixin') bundleCloud(root, dir, env, compiler('esbuild'))
        }
      }
    ],
    server: {
      port: 5188,
      proxy: {
        // /api/index.js 是前端模块，只有后端接口交给本机服务。
        '^/api/(session|sishi|confirm|admin|auth/[a-z]+)$': 'http://127.0.0.1:3211',
        '/admin/': 'http://127.0.0.1:3211',
        '/covers': 'http://127.0.0.1:3211',
        '/avatars': 'http://127.0.0.1:3211',
        '/photos': 'http://127.0.0.1:3211'
      },
      fs: { allow: [root, resolve(compiler.resolve('vite'), '../../..')], deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/server/**', '**/deploy/**'] }
    }
  }
})
