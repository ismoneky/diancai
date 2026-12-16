import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { GatheringService } from '../gathering/gathering.service'
import { DiaryService } from '../diary/diary.service'
import { UploadModule } from '../upload/upload.module'
import { RecipeService } from '../recipe/recipe.service'
import { KitchenController } from './kitchen.controller'
import { KitchenService } from './kitchen.service'

@Module({
  imports: [AuthModule, UploadModule],
  controllers: [KitchenController],
  providers: [KitchenService, RecipeService, DiaryService, GatheringService],
  exports: [KitchenService, RecipeService, GatheringService]
})
export class KitchenModule {}
