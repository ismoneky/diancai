import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common'
import type { Request } from 'express'
import { AuthService } from './auth.service'

export type AuthRequest = Request & { uid: string }

@Injectable()
export class MiniGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthRequest>()
    req.uid = this.auth.miniUser(req)
    return true
  }
}

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthRequest>()
    req.uid = this.auth.webUser(req)
    return true
  }
}
