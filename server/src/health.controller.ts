import { Controller, Get, Res } from '@nestjs/common'
import type { Response } from 'express'
import { DatabaseService } from './common/database.service'

@Controller()
export class HealthController {
  constructor(private readonly db: DatabaseService) {}

  @Get('healthz')
  check(@Res() res: Response) {
    res.set('Cache-Control', 'no-store')
    if (!this.db.isReady()) return res.status(503).json({ status: 'unavailable' })
    return res.json({ status: 'ok' })
  }
}
