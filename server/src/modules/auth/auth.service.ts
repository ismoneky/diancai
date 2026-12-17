import { Injectable, UnauthorizedException } from '@nestjs/common'
import type { Request, Response } from 'express'
import { createHash, randomBytes } from 'node:crypto'
import { Config } from '../../common/config'
import { DatabaseService } from '../../common/database.service'
import { check } from '../../common/domain'
import { UserService } from '../user/user.service'

const random = () => randomBytes(32).toString('hex')
const hash = (value: string) => createHash('sha256').update(value).digest('hex')
export const uidFor = (value: string) => 'u' + hash(value).slice(0, 18)
const valid = (key: unknown): key is string => typeof key === 'string' && /^[0-9a-f]{64}$/.test(key)
const webKey = (req: Request) => (req.get('cookie') || '').match(/(?:^|;\s*)sishi_web=([a-f0-9]{64})(?:;|$)/)?.[1]
const denied = () => new UnauthorizedException('登录已过期，请重新登录')
type Challenge = { scan: string, expires: number, uid?: string }

@Injectable()
export class AuthService {
  private readonly pending = new Map<string, Challenge>()
  private readonly kind: string
  private readonly cookieOptions: { httpOnly: true, secure: boolean, sameSite: 'strict', path: string }

  constructor(private readonly config: Config, private readonly db: DatabaseService, private readonly users: UserService) {
    // 旧版 wx 会话没有绑定记录，客户端遇到 401 会用微信 code 静默重登。
    this.kind = config.production ? 'wx:' + config.options.appId : 'local'
    this.cookieOptions = { httpOnly: true, secure: config.production, sameSite: 'strict', path: '/api' }
    db.sql.exec('CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, uid TEXT, kind TEXT, expires INTEGER)')
  }

  private async wechat(code: string) {
    const { appId, appSecret, exchange } = this.config.options
    if (exchange) return exchange(code)
    const params = new URLSearchParams({ appid: appId!, secret: appSecret!, js_code: code, grant_type: 'authorization_code' })
    try {
      const response = await fetch('https://api.weixin.qq.com/sns/jscode2session?' + params, {
        signal: AbortSignal.timeout(8000), redirect: 'error'
      })
      if (response.ok) return await response.json() as { openid?: string, unionid?: string }
    } catch { /* 不记录包含密钥的请求 URL。 */ }
  }

  private issue(uid: string, kind: string, ttl: number) {
    const token = random()
    this.db.sql.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now())
    this.db.sql.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(hash(token), uid, kind, Date.now() + ttl)
    return token
  }

  private session(token: string | undefined, kind: string) {
    if (!valid(token)) return
    const uid = this.db.sql.prepare('SELECT uid FROM sessions WHERE hash=? AND kind=? AND expires>?')
      .get(hash(token), kind, Date.now())?.uid
    if (typeof uid === 'string') return uid
  }

  async login(code: unknown) {
    if (!this.config.production) return { token: random() }
    check(typeof code === 'string' && code.length > 0 && code.length <= 256, '请在微信小程序中登录')
    const identity = await this.wechat(code)
    const openid = typeof identity === 'string' ? identity : identity?.openid
    const unionid = typeof identity === 'object' && identity ? identity.unionid : undefined
    check(typeof openid === 'string' && openid, '微信登录失败，请重试')
    const appId = this.config.options.appId!
    return this.db.transaction(async db => {
      const uid = this.users.bindWechat(appId, openid, unionid, uidFor(appId + '/' + openid), db.config.avatars[0])
      return { token: this.issue(uid, this.kind, 7 * 86400000) }
    })
  }

  miniUser(req: Request) {
    const key = req.get('authorization') || ''
    const token = key.slice(7)
    if (!key.startsWith('Bearer ') || !valid(token)) throw denied()
    const uid = this.config.production ? this.session(token, this.kind) : uidFor(key)
    if (!uid) throw denied()
    check(this.users.enabled(uid), '此账号已停用')
    return uid
  }

  webUser(req: Request) {
    const uid = this.session(webKey(req), this.kind + '-web')
    if (!this.users.enabled(uid)) throw denied()
    return uid
  }

  info(req: Request) {
    const uid = this.session(webKey(req), this.kind + '-web')
    const sameDevice = this.config.production || uid === uidFor(req.get('authorization') || '')
    return { local: !this.config.production, loggedIn: this.users.enabled(uid) && sameDevice }
  }

  webLogin(res: Response, uid: string) {
    check(this.users.enabled(uid), '此账号已停用')
    const maxAge = 12 * 3600000
    res.cookie('sishi_web', this.issue(uid, this.kind + '-web', maxAge), { ...this.cookieOptions, maxAge })
    return { ok: true }
  }

  logout(req: Request, res: Response) {
    const key = webKey(req)
    if (key) this.db.sql.prepare('DELETE FROM sessions WHERE hash=?').run(hash(key))
    res.clearCookie('sishi_web', this.cookieOptions)
    return { ok: true }
  }

  private expire() {
    for (const [key, row] of this.pending) if (row.expires <= Date.now()) this.pending.delete(key)
  }

  // 浏览器保留查询凭证，手机只会收到一次性的确认凭证。
  qr() {
    this.expire()
    check(this.pending.size < 300, '稍后再试')
    const scan = random(), key = random(), expires = Date.now() + 120000
    this.pending.set(hash(key), { scan: hash(scan), expires })
    return { scan, key, expires }
  }

  confirm(scan: unknown, uid: string) {
    this.expire()
    const digest = valid(scan) ? hash(scan) : null
    const row = [...this.pending.values()].find(r => r.scan === digest)
    check(row && !row.uid, '二维码已失效，请在电脑上刷新')
    row.uid = uid
    return { ok: true }
  }

  poll(key: unknown, res: Response) {
    this.expire()
    if (!valid(key)) return { expired: true }
    const row = this.pending.get(hash(key))
    if (!row) return { expired: true }
    if (!row.uid) return { waiting: true }
    this.pending.delete(hash(key))
    return this.webLogin(res, row.uid)
  }
}
