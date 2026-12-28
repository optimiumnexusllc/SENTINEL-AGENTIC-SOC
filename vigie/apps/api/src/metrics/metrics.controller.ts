import { Controller, Get, Header } from '@nestjs/common';
import { Public } from '../auth/public.decorator';
import { DbService } from '../db/db.service';
import { renderParcMetrics } from './metrics';
import { CTI_STALE_THRESHOLD_SECONDS } from '../cti/cti-freshness';
import { SLA_DUE_SOON_SECONDS } from '../vulnerabilities/sla';
import { ACK_DUE_SOON_SECONDS } from '../incidents/incident-sla';

/**
 * Endpoint Prometheus de la posture d'archivage du parc. PUBLIC (comme les
 * sondes de santé) : un scrapeur ne présente pas d'identité, et seules des
 * métriques AGRÉGÉES (comptes, jamais de données tenant) sont exposées. L'accès
 * est restreint par NetworkPolicy au namespace de supervision. Les traces et les
 * métriques applicatives générales partent par ailleurs en OTLP (otel/otel.ts).
 */
@Controller()
export class MetricsController {
  constructor(private readonly db: DbService) {}

  @Public()
  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  async metrics(): Promise<string> {
    const [parc, lastAnchor, cti, sla, incidentSla, lifecycle, remediation, webhook] = await Promise.all([
      this.db.parcMetrics(),
      this.db.lastAnchorSuccess(),
      this.db.ctiFreshnessSummary(CTI_STALE_THRESHOLD_SECONDS),
      this.db.parcSlaMetrics(SLA_DUE_SOON_SECONDS),
      this.db.parcIncidentSlaMetrics(ACK_DUE_SOON_SECONDS),
      this.db.parcIncidentLifecycleMetrics(),
      this.db.parcVulnRemediationMetrics(),
      this.db.parcWebhookDeliveryMetrics(),
    ]);
    return renderParcMetrics(parc, lastAnchor, cti, sla, incidentSla, lifecycle, remediation, webhook);
  }
}
