import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common'
import express, { Express, Response } from 'express'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Config, projectRoot } from './config'

@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>()
    if (res.headersSent) return
    if (error instanceof Error && 'safe' in error && error.safe) {
      return res.status(400).json({ error: error.message })
    }
    if (error instanceof HttpException && error.getStatus() < 500) {
      const status = error.getStatus()
      return res.status(status).json({ error: status === 404 ? '接口不存在' : error.message })
    }
    console.error('请求失败', error instanceof Error ? error.name : 'unknown')
    return res.status(500).json({ error: '暂时无法处理，请稍后再试' })
  }
}

export function configureHttp(http: Express, config: Config) {
  http.disable('x-powered-by')
  http.use((req, res, next) => {
    if (!config.production && !['localhost', '127.0.0.1', '[::1]'].includes(req.hostname)) return res.sendStatus(403)
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' })
    next()
  })
  const json = express.json({ limit: '1mb' }), upload = express.json({ limit: '9mb' })
  http.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (!req.is('application/json')) return res.status(415).json({ error: '需要 JSON 请求' })
    const parse = req.path === '/sishi' || req.path === '/admin' ? upload : json
    parse(req, res, err => {
      if (err) return res.status(400).json({ error: '文件过大或请求格式有误' })
      next()
    })
  })
  http.use(['/api/auth', '/api/admin'], (req, res, next) => {
    if (req.get('x-sishi') !== 'web') return res.status(403).json({ error: '请从工作台访问' })
    next()
  })
  const packaged = config.production && existsSync(join(projectRoot, 'public/admin/index.html'))
  http.use('/admin', express.static(join(projectRoot, packaged ? 'public/admin' : 'admin/dist')))
  http.use('/static', express.static(join(projectRoot, packaged ? 'public/static' : 'miniapp/static')))
  if (config.production) http.get('/', (_, res) => res.redirect('/admin/'))
  else {
    http.use(express.static(join(projectRoot, 'miniapp/dist/build/h5')))
    http.use(express.static(join(projectRoot, 'miniapp/unpackage/dist/build/h5')))
  }
}
