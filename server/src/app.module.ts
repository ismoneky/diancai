import { DynamicModule, Module } from '@nestjs/common'
import { Config } from './common/config'
import { CoreModule } from './common/core.module'
import { HealthController } from './health.controller'
import { AdminModule } from './modules/admin/admin.module'
import { KitchenModule } from './modules/kitchen/kitchen.module'

@Module({ controllers: [HealthController] })
export class AppModule {
  static register(config: Config): DynamicModule {
    return { module: AppModule, imports: [CoreModule.register(config), KitchenModule, AdminModule] }
  }
}
