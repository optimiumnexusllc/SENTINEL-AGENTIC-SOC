import { Module } from '@nestjs/common';
import { AssetsController } from './assets/assets.controller';
import { MeController } from './me/me.controller';
import { DbService } from './db/db.service';

@Module({
  controllers: [MeController, AssetsController],
  providers: [DbService],
})
export class AppModule {}
