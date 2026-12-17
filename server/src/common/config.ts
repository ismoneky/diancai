import { resolve } from 'node:path'
import type { Project } from './storage'

export const projectRoot = resolve(__dirname, '../..')

export interface ServerOptions {
  dir: string
  project?: Project
  production?: boolean
  seed?: boolean
  appId?: string
  appSecret?: string
  admins?: string[]
  exchange?: (code: string) => Promise<string | { openid: string, unionid?: string } | null>
}

export class Config {
  readonly production: boolean
  readonly dir: string

  constructor(readonly options: ServerOptions) {
    this.production = options.production !== false
    if (this.production && (!options.appId || options.appId === 'touristappid' || !options.appSecret)) {
      throw new Error('正式环境必须配置 WX_APPID 和 WX_APP_SECRET')
    }
    this.dir = resolve(options.dir)
  }
}

export function dataDir(production: boolean) {
  return resolve(projectRoot, process.env.DATA_DIR || (production ? 'data/production' : 'data'))
}

export function environment(): ServerOptions {
  // 只有显式启动本机预览才使用演示身份。
  const production = !process.argv.includes('--local') || process.env.NODE_ENV === 'production'
    || process.argv.includes('--production')
  return {
    production, dir: dataDir(production), seed: process.env.DEMO === '1',
    appId: process.env.WX_APPID, appSecret: process.env.WX_APP_SECRET,
    admins: production ? (process.env.ADMIN_USER_IDS || '').split(',').map(id => id.trim()).filter(Boolean) : undefined
  }
}
