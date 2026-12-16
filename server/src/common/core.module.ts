import { DynamicModule, Global, Module } from '@nestjs/common'
import { Config } from './config'
import { DatabaseService } from './database.service'
import { UserService } from '../modules/user/user.service'

@Global()
@Module({})
export class CoreModule {
  static register(config: Config): DynamicModule {
    return {
      module: CoreModule,
      providers: [{ provide: Config, useValue: config }, DatabaseService, UserService],
      exports: [Config, DatabaseService, UserService]
    }
  }
}
