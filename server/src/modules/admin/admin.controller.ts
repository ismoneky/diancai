import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common'
import { Command } from '../../common/domain'
import { AdminGuard, AuthRequest } from '../auth/auth.guard'
import { GatheringService } from '../gathering/gathering.service'
import { AdminService } from './admin.service'

@Controller('api/admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService, private readonly gatherings: GatheringService) {}

  @Post() @HttpCode(200)
  async execute(@Req() req: AuthRequest, @Body() command: Command) {
    return this.gatherings.withCovers(await this.admin.execute(req.uid, command))
  }
}
