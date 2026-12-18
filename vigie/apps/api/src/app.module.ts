import { Module } from '@nestjs/common';
import { AssetsController } from './assets/assets.controller';
import { MeController } from './me/me.controller';
import { VulnerabilitiesController } from './vulnerabilities/vulnerabilities.controller';
import { WazuhController } from './wazuh/wazuh.controller';
import { WazuhService } from './wazuh/wazuh.service';
import { IncidentsController } from './incidents/incidents.controller';
import { IncidentsService } from './incidents/incidents.service';
import { AdminController } from './admin/admin.controller';
import { AdminService } from './admin/admin.service';
import { HealthController } from './health/health.controller';
import { RegTimerClient } from './regtimer/regtimer.client';
import { DbService } from './db/db.service';

@Module({
  controllers: [
    MeController,
    AssetsController,
    VulnerabilitiesController,
    WazuhController,
    IncidentsController,
    AdminController,
    HealthController,
  ],
  providers: [DbService, WazuhService, IncidentsService, RegTimerClient, AdminService],
})
export class AppModule {}
