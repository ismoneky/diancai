import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common'
import { Command } from '../../common/domain'
import { MiniGuard, AuthRequest } from '../auth/auth.guard'
import { GatheringService } from '../gathering/gathering.service'
import { KitchenService } from './kitchen.service'

@Controller('api/sishi')
@UseGuards(MiniGuard)
export class KitchenController {
  constructor(private readonly kitchen: KitchenService, private readonly gatherings: GatheringService) {}

  @Post() @HttpCode(200)
  async execute(@Req() req: AuthRequest, @Body() command: Command) {
    return this.gatherings.withCovers(await this.kitchen.run(req.uid, command))
  }
}
