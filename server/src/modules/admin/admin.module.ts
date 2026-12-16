import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { KitchenModule } from '../kitchen/kitchen.module'
import { AdminController } from './admin.controller'
import { AdminService } from './admin.service'

@Module({ imports: [AuthModule, KitchenModule], controllers: [AdminController], providers: [AdminService] })
export class AdminModule {}
