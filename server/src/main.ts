import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { AppModule } from './app.module'
import { Config, environment, ServerOptions } from './common/config'
import { ApiErrorFilter, configureHttp } from './common/http'
import { KitchenService } from './modules/kitchen/kitchen.service'

export async function createServer(options: ServerOptions) {
  const config = new Config(options)
  const app = await NestFactory.create<NestExpressApplication>(AppModule.register(config), {
    bodyParser: false, abortOnError: false, logger: false
  })
  configureHttp(app.getHttpAdapter().getInstance(), config)
  app.useGlobalFilters(new ApiErrorFilter())
  await app.init()
  return { app, run: app.get(KitchenService).run, close: () => app.close() }
}

async function bootstrap() {
  const options = environment()
  const { app } = await createServer(options)
  const port = Number(process.env.PORT || 3211)
  app.enableShutdownHooks(['SIGTERM', 'SIGINT'])
  await app.listen(port, '127.0.0.1')
  console.log(options.production ? '正式服务' : '本机预览，禁止公网转发', await app.getUrl() + '/admin/')
}

if (require.main === module) {
  bootstrap().catch(err => {
    console.error('服务启动失败', err.message)
    process.exitCode = 1
  })
}
