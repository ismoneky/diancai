import { Module } from '@nestjs/common'
import { AuthService } from './auth.service'
import { AuthController } from './auth.controller'
import { AdminGuard, MiniGuard } from './auth.guard'

@Module({
  controllers: [AuthController],
  providers: [AuthService, MiniGuard, AdminGuard],
  exports: [AuthService, MiniGuard, AdminGuard]
})
export class AuthModule {}
