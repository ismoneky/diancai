import { Controller, Get, Param, Query, Res } from '@nestjs/common'
import type { Response } from 'express'
import { join } from 'node:path'
import { Config } from '../../common/config'
import { Folder, UploadService } from './upload.service'

@Controller()
export class UploadController {
  constructor(private readonly uploads: UploadService, private readonly config: Config) {}

  @Get(['photos/:name', 'covers/:name', 'avatars/:name'])
  send(@Param('name') name: string, @Query('until') until: unknown, @Query('sig') sig: unknown,
    @Query('ref') ref: unknown, @Res() res: Response) {
    const folder: Folder = res.req.path.startsWith('/photos/') ? 'photos' :
      res.req.path.startsWith('/avatars/') ? 'avatars' : 'covers'
    if (!this.uploads.allowed(folder, name, until, sig, ref)) return res.sendStatus(403)
    res.set('Cache-Control', 'private, no-store').sendFile(name, { root: join(this.config.dir, folder), cacheControl: false })
  }
}
