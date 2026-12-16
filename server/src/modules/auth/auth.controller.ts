import { Body, Controller, HttpCode, NotFoundException, Post, Req, Res, UseGuards } from '@nestjs/common'
import type { Request, Response } from 'express'
import { Config } from '../../common/config'
import { AuthService } from './auth.service'
import { AuthRequest, MiniGuard } from './auth.guard'

@Controller('api')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly config: Config) {}

  @Post('session') @HttpCode(200)
  login(@Body('code') code: unknown) {
    return this.auth.login(code)
  }

  @Post('confirm') @HttpCode(200) @UseGuards(MiniGuard)
  confirm(@Req() req: AuthRequest, @Body('scan') scan: unknown) {
    return this.auth.confirm(scan, req.uid)
  }

  @Post('auth/info') @HttpCode(200)
  info(@Req() req: Request) {
    return this.auth.info(req)
  }

  @Post('auth/local') @HttpCode(200)
  local(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    if (this.config.production) throw new NotFoundException('接口不存在')
    return this.auth.webLogin(res, this.auth.miniUser(req))
  }

  @Post('auth/logout') @HttpCode(200)
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.logout(req, res)
  }

  @Post('auth/qr') @HttpCode(200)
  qr() {
    return this.auth.qr()
  }

  @Post('auth/poll') @HttpCode(200)
  poll(@Body('key') key: unknown, @Res({ passthrough: true }) res: Response) {
    return this.auth.poll(key, res)
  }
}
