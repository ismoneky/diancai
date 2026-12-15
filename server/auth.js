const { createHash, randomBytes } = require('node:crypto')
const { check } = require('../cloudfunctions/sishi/model')

const random = () => randomBytes(32).toString('hex')
const hash = data => createHash('sha256').update(data).digest('hex')
const uidFor = data => 'u'+hash(data).slice(0,18)
const valid = key => typeof key==='string' && /^[0-9a-f]{64}$/.test(key)
const denied = res => res.status(401).json({error:'登录已过期，请重新登录'})
const day = 86400000

async function wechat(code,{appId,appSecret}) {
  const params = new URLSearchParams({appid:appId,secret:appSecret,js_code:code,grant_type:'authorization_code'})
  try {
    const response = await fetch('https://api.weixin.qq.com/sns/jscode2session?'+params, {
      signal:AbortSignal.timeout(8000),redirect:'error'
    })
    if (response.ok) return (await response.json()).openid
  } catch { /* 不记录带有 AppSecret 的请求地址。 */ }
}

function auth(app,sql,options) {
  const { production,appId,admins,exchange=wechat }=options
  const isAdmin = uid => admins ? admins.includes(uid) : !production
  sql.exec('CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, uid TEXT, kind TEXT, expires INTEGER)')
  const session=sql.prepare('SELECT uid FROM sessions WHERE hash=? AND kind=? AND expires>?')
  const account=sql.prepare("SELECT json_extract(value, '$.disabled') AS disabled FROM docs WHERE id=?")
  const enabled = uid => uid && !account.get(uid)?.disabled
  const kind = production ? 'wx' : 'local'
  const cookie = 'sishi_web'
  const cookieOpts = {httpOnly:true,secure:production,sameSite:'strict',path:'/api'}
  const webKey = req => (req.get('cookie') || '').match(/(?:^|;\s*)sishi_web=([a-f0-9]{64})(?:;|$)/)?.[1]
  function issue(uid,type,ttl) {
    const token=random()
    sql.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now())
    sql.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(hash(token),uid,type,Date.now()+ttl)
    return token
  }
  function webLogin(res,uid) {
    check(enabled(uid),'此账号已停用')
    const maxAge=12*3600000
    res.cookie(cookie,issue(uid,kind+'-web',maxAge),{...cookieOpts,maxAge})
    res.json({ok:true})
  }
  function mini(req,res,next) {
    const key=req.get('authorization') || ''
    const token=key.slice(7)
    if (!key.startsWith('Bearer ') || !valid(token)) return denied(res)
    req.uid=production ? session.get(hash(token),kind,Date.now())?.uid : uidFor(key)
    if (!req.uid) return denied(res)
    check(enabled(req.uid),'此账号已停用')
    next()
  }
  function web(req,res,next) {
    const token=webKey(req)
    req.uid=token && session.get(hash(token),kind+'-web',Date.now())?.uid
    if (!enabled(req.uid)) return denied(res)
    next()
  }
  // XHR-only endpoints. No cross-origin access is granted.
  app.use(['/api/auth','/api/admin'],(req,res,next)=>{
    if (req.get('x-sishi')!=='web' || !req.is('application/json')) return res.status(403).json({error:'请从工作台访问'})
    next()
  })
  app.post('/api/session',async (req,res)=>{
    if (!production) return res.json({token:random()})
    const code=req.body?.code
    check(typeof code==='string' && code.length>0 && code.length<=256,'请在微信小程序中登录')
    const openid=await exchange(code,options)
    check(typeof openid==='string' && openid,'微信登录失败，请重试')
    const uid=uidFor(appId+'/'+openid)
    check(enabled(uid),'此账号已停用')
    res.json({token:issue(uid,kind,7*day)})
  })
  app.post('/api/auth/info',(req,res)=>{
    const key=webKey(req)
    const uid=key && session.get(hash(key),kind+'-web',Date.now())?.uid
    const sameDevice=production || uid===uidFor(req.get('authorization') || '')
    res.json({local:!production,loggedIn:!!enabled(uid) && sameDevice})
  })
  if (!production) app.post('/api/auth/local',mini,(req,res)=>webLogin(res,req.uid))
  app.post('/api/auth/logout',(req,res)=>{
    const key=webKey(req)
    if (key) sql.prepare('DELETE FROM sessions WHERE hash=?').run(hash(key))
    res.clearCookie(cookie,cookieOpts).json({ok:true})
  })
  // 码里只有确认凭证，浏览器另持一个查询凭证。两者都只能使用一次。
  const pending=new Map()
  const dropExpired=()=>{
    for (const [key,row] of pending) if (row.expires<=Date.now()) pending.delete(key)
  }
  app.post('/api/auth/qr',(_,res)=>{
    dropExpired()
    check(pending.size<300,'稍后再试')
    const scan=random(), key=random(), expires=Date.now()+120000
    pending.set(hash(key),{scan:hash(scan),expires})
    res.json({scan,key,expires})
  })
  app.post('/api/confirm',mini,(req,res)=>{
    dropExpired()
    const scan=req.body?.scan
    const row=valid(scan) && [...pending.values()].find(r=>r.scan===hash(scan))
    check(row && !row.uid,'二维码已失效，请在电脑上刷新')
    row.uid=req.uid
    res.json({ok:true})
  })
  app.post('/api/auth/poll',(req,res)=>{
    dropExpired()
    const key=req.body?.key
    const row=valid(key) && pending.get(hash(key))
    if (!row) return res.json({expired:true})
    if (!row.uid) return res.json({waiting:true})
    pending.delete(hash(key))
    webLogin(res,row.uid)
  })
  return {mini,web,isAdmin}
}
module.exports={auth,uidFor}
