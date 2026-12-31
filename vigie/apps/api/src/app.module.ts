import { Module } from '@nestjs/common';
import { AssetsController } from './assets/assets.controller';
import { MeController } from './me/me.controller';
import { VulnerabilitiesController } from './vulnerabilities/vulnerabilities.controller';
import { WazuhController } from './wazuh/wazuh.controller';
import { WazuhService } from './wazuh/wazuh.service';
import { DetectionIngestController } from './ingest/detection-ingest.controller';
import { DetectionIngestService } from './ingest/detection-ingest.service';
import { IncidentsController } from './incidents/incidents.controller';
import { IncidentsService } from './incidents/incidents.service';
import { AdminController } from './admin/admin.controller';
import { AdminService } from './admin/admin.service';
import { HealthController } from './health/health.controller';
import { SoarController } from './soar/soar.controller';
import { SoarService } from './soar/soar.service';
import { DashboardController } from './dashboard/dashboard.controller';
import { DashboardService } from './dashboard/dashboard.service';
import { NotificationsController } from './notifications/notifications.controller';
import { NotificationsService } from './notifications/notifications.service';
import { CtiController } from './cti/cti.controller';
import { CtiService } from './cti/cti.service';
import { TenantsController } from './tenants/tenants.controller';
import { TenantsService } from './tenants/tenants.service';
import { BillingController } from './billing/billing.controller';
import { BillingService } from './billing/billing.service';
import { ComplianceController } from './compliance/compliance.controller';
import { ComplianceService } from './compliance/compliance.service';
import { PlatformController } from './platform/platform.controller';
import { PlatformService } from './platform/platform.service';
import { ClusterController } from './cluster/cluster.controller';
import { ClusterService } from './cluster/cluster.service';
import { MetricsController } from './metrics/metrics.controller';
import { AuditController } from './audit/audit.controller';
import { RegTimerClient } from './regtimer/regtimer.client';
import { NetworkPostureController } from './network-posture/network-posture.controller';
import { NetworkPostureService } from './network-posture/network-posture.service';
import { DbService } from './db/db.service';

@Module({
  controllers: [
    MeController,
    AssetsController,
    VulnerabilitiesController,
    WazuhController,
    DetectionIngestController,
    IncidentsController,
    AdminController,
    HealthController,
    SoarController,
    DashboardController,
    NotificationsController,
    CtiController,
    TenantsController,
    BillingController,
    ComplianceController,
    PlatformController,
    ClusterController,
    MetricsController,
    AuditController,
    NetworkPostureController,
  ],
  providers: [
    DbService,
    WazuhService,
    DetectionIngestService,
    IncidentsService,
    RegTimerClient,
    AdminService,
    SoarService,
    DashboardService,
    NotificationsService,
    CtiService,
    TenantsService,
    BillingService,
    ComplianceService,
    PlatformService,
    ClusterService,
    NetworkPostureService,
  ],
})
export class AppModule {}
