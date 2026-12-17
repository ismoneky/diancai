import 'reflect-metadata'
import { existsSync } from 'node:fs'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { AppModule } from './app.module'
import { Config, environment, ServerOptions } from './common/config'
import { DatabaseService } from './common/database.service'
import { containerStorage, inContainer } from './common/storage'
import { ApiErrorFilter, configureHttp } from './common/http'
import { KitchenService } from './modules/kitchen/kitchen.service'

export async function createServer(options: ServerOptions) {
  const config = new Config(options)
  const app = await NestFactory.create<NestExpressApplication>(AppModule.register(config), {
    bodyParser: false, abortOnError: false, logger: false
  })
  const database = app.get(DatabaseService)
  configureHttp(app.getHttpAdapter().getInstance(), config, () => database.hasCurrentStorage())
  app.useGlobalFilters(new ApiErrorFilter())
  await app.init()
  return { app, run: app.get(KitchenService).run, close: () => app.close() }
}

async function bootstrap() {
  if (process.argv.includes('--local') && existsSync('.env')) process.loadEnvFile('.env')
  const options = environment()
  if (inContainer()) {
    if (!options.production) throw new Error('容器不能使用本机预览，请使用 --production')
    Object.assign(options, containerStorage())
  }
  const { app } = await createServer(options)
  const port = Number(process.env.PORT || 3211)
  app.enableShutdownHooks(['SIGTERM', 'SIGINT'])
  // 容器内需要接收端口映射的流量。开发预览即使误配也只允许本机访问。
  const host = options.production && process.env.SISHI_BIND === '0.0.0.0' ? '0.0.0.0' : '127.0.0.1'
  await app.listen(port, host)
  const label = options.project === 'sishi-test' ? '测试服务' : options.production ? '正式服务' : '本机预览，禁止公网转发'
  console.log(label, await app.getUrl() + '/healthz')
}

if (require.main === module) {
  bootstrap().catch(err => {
    console.error('服务启动失败', err.message)
    process.exitCode = 1
  })
}
