import { Module } from '@nestjs/common';
import { AssetsController } from './assets/assets.controller';
import { MeController } from './me/me.controller';
import { VulnerabilitiesController } from './vulnerabilities/vulnerabilities.controller';
import { WazuhController } from './wazuh/wazuh.controller';
import { WazuhService } from './wazuh/wazuh.service';
import { DbService } from './db/db.service';

@Module({
  controllers: [MeController, AssetsController, VulnerabilitiesController, WazuhController],
  providers: [DbService, WazuhService],
})
export class AppModule {}
