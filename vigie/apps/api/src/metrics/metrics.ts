// Rendu des métriques au format d'exposition Prometheus (texte), en fonction
// PURE. N'expose que des COMPTES agrégés du parc — aucune donnée tenant. Une
// alerte se déclenche typiquement si vigie_parc_reports_unarchived > 0.
import type { ParcMetrics, CtiMetrics, SlaParcMetrics, IncidentSlaParcMetrics, IncidentLifecycleParcMetrics, VulnRemediationParcMetrics, WebhookDeliveryParcMetrics } from '../db/db.service';

const MS_PER_SECOND = 1000;

interface Metric {
  name: string;
  help: string;
  value: number;
}

function metricsOf(m: ParcMetrics): Metric[] {
  return [
    { name: 'vigie_parc_tenants', help: 'Nombre de tenants provisionnés', value: m.tenants },
    { name: 'vigie_parc_reports_issued', help: 'Tenants ayant émis au moins un relevé', value: m.issued },
    { name: 'vigie_parc_reports_archived', help: 'Tenants dont la dernière émission est archivée (coffre WORM)', value: m.archived },
    {
      name: 'vigie_parc_reports_unarchived',
      help: 'Tenants dont la dernière émission N\'est PAS archivée (signal d\'alerte)',
      value: m.unarchived,
    },
    { name: 'vigie_parc_reports_never_issued', help: 'Tenants n\'ayant jamais émis de relevé', value: m.neverIssued },
    { name: 'vigie_report_issuance_total', help: 'Total de relevés émis (registre append-only)', value: m.issuances },
  ];
}

function renderMetric(m: Metric): string {
  return `# HELP ${m.name} ${m.help}\n# TYPE ${m.name} gauge\n${m.name} ${m.value}`;
}

function timestampBlock(name: string, help: string, at: Date | null): string {
  const seconds = at === null ? 0 : Math.floor(at.getTime() / MS_PER_SECOND);
  return [`# HELP ${name} ${help}`, `# TYPE ${name} gauge`, `${name} ${seconds}`].join('\n');
}

/**
 * Document d'exposition Prometheus pour la posture d'archivage du parc.
 * `lastAnchorAt` : date du dernier ancrage RÉUSSI de la tête (0 si aucun) — une
 * alerte se déclenche si elle devient trop ancienne (CronJob d'ancrage arrêté
 * silencieusement : la garantie anti-réécriture se périme sans échouer).
 */
function ctiMetricsOf(cti: CtiMetrics): Metric[] {
  return [
    { name: 'vigie_cti_signals_total', help: 'Signaux CTI enregistrés (KEV/exploité/EPSS)', value: cti.total },
    {
      name: 'vigie_cti_signals_stale',
      help: 'Signaux CTI périmés (au-delà du seuil de fraîcheur — signal d\'alerte)',
      value: cti.stale,
    },
  ];
}

function slaMetricsOf(sla: SlaParcMetrics): Metric[] {
  return [
    { name: 'vigie_vulnerabilities_open', help: 'Vulnérabilités ouvertes soumises au SLA (tout le parc)', value: sla.open },
    {
      name: 'vigie_vulnerabilities_overdue',
      help: 'Vulnérabilités en dépassement de SLA (signal d\'alerte)',
      value: sla.overdue,
    },
    { name: 'vigie_vulnerabilities_due_soon', help: 'Vulnérabilités dont l\'échéance SLA est proche', value: sla.dueSoon },
  ];
}

function incidentSlaMetricsOf(isla: IncidentSlaParcMetrics): Metric[] {
  return [
    { name: 'vigie_incidents_open', help: 'Incidents en attente de prise en charge (tout le parc)', value: isla.open },
    {
      name: 'vigie_incidents_ack_overdue',
      help: 'Incidents dont le délai d\'acquittement est dépassé (signal d\'alerte)',
      value: isla.overdue,
    },
    { name: 'vigie_incidents_ack_due_soon', help: 'Incidents dont l\'échéance d\'acquittement est proche', value: isla.dueSoon },
  ];
}

function incidentLifecycleMetricsOf(life: IncidentLifecycleParcMetrics): Metric[] {
  // MTTA/MTTR omis quand null (aucun échantillon) : ne pas publier un 0 trompeur.
  const base: Metric[] = [
    { name: 'vigie_incidents_resolved_total', help: 'Incidents résolus (tout le parc)', value: life.resolved },
    {
      name: 'vigie_incidents_resolution_overdue',
      help: 'Incidents dont le délai de résolution est dépassé (signal d\'alerte)',
      value: life.resolutionOverdue,
    },
    { name: 'vigie_incidents_unassigned_open', help: 'Incidents ouverts sans analyste assigné', value: life.unassignedOpen },
  ];
  const mtta: Metric[] =
    life.mttaMinutes === null ? [] : [{ name: 'vigie_incidents_mtta_minutes', help: 'Temps moyen d\'acquittement (minutes)', value: life.mttaMinutes }];
  const mttr: Metric[] =
    life.mttrMinutes === null ? [] : [{ name: 'vigie_incidents_mttr_minutes', help: 'Temps moyen de résolution (minutes)', value: life.mttrMinutes }];
  return [...base, ...mtta, ...mttr];
}

function vulnRemediationMetricsOf(rem: VulnRemediationParcMetrics): Metric[] {
  const base: Metric[] = [
    { name: 'vigie_vuln_remediated_total', help: 'Vulnérabilités remédiées (tout le parc)', value: rem.remediated },
    { name: 'vigie_vuln_open', help: 'Vulnérabilités ouvertes (non corrigées, non acceptées)', value: rem.open },
    { name: 'vigie_vuln_unassigned_open', help: 'Vulnérabilités ouvertes sans responsable assigné', value: rem.unassignedOpen },
  ];
  // MTTR omis quand null (aucun échantillon) : ne pas publier un 0 trompeur.
  const mttr: Metric[] =
    rem.mttrMinutes === null ? [] : [{ name: 'vigie_vuln_mttr_minutes', help: 'Temps moyen de remédiation des vulnérabilités (minutes)', value: rem.mttrMinutes }];
  return [...base, ...mttr];
}

function webhookDeliveryMetricsOf(w: WebhookDeliveryParcMetrics): Metric[] {
  return [
    { name: 'vigie_webhook_deliveries_total', help: 'Tentatives de livraison webhook (tout le parc)', value: w.attempts },
    { name: 'vigie_webhook_delivery_failures_total', help: 'Tentatives de livraison webhook échouées (non 2xx / réseau)', value: w.failures },
    { name: 'vigie_webhook_pending_backoff', help: 'Notifications en attente de ré-essai (backoff en cours)', value: w.pendingBackoff },
    { name: 'vigie_webhook_configured_tenants', help: 'Tenants avec un webhook de livraison configuré', value: w.webhooksConfigured },
  ];
}

export function renderParcMetrics(
  m: ParcMetrics,
  lastAnchorAt: Date | null = null,
  cti: CtiMetrics | null = null,
  sla: SlaParcMetrics | null = null,
  incidentSla: IncidentSlaParcMetrics | null = null,
  lifecycle: IncidentLifecycleParcMetrics | null = null,
  remediation: VulnRemediationParcMetrics | null = null,
  webhook: WebhookDeliveryParcMetrics | null = null,
): string {
  const blocks = metricsOf(m).map(renderMetric);
  const lastBlock = timestampBlock(
    'vigie_report_issuance_last_timestamp_seconds',
    'Horodatage Unix de la dernière émission (0 si aucune)',
    m.lastAt,
  );
  const anchorBlock = timestampBlock(
    'vigie_anchor_last_success_timestamp_seconds',
    'Horodatage Unix du dernier ancrage réussi de la tête (0 si aucun)',
    lastAnchorAt,
  );
  // CTI, SLA et SLA incident optionnels (rétro-compatibilité) : omis si non fournis.
  const ctiBlocks = cti === null ? [] : ctiMetricsOf(cti).map(renderMetric);
  const slaBlocks = sla === null ? [] : slaMetricsOf(sla).map(renderMetric);
  const incidentBlocks = incidentSla === null ? [] : incidentSlaMetricsOf(incidentSla).map(renderMetric);
  const lifecycleBlocks = lifecycle === null ? [] : incidentLifecycleMetricsOf(lifecycle).map(renderMetric);
  const remediationBlocks = remediation === null ? [] : vulnRemediationMetricsOf(remediation).map(renderMetric);
  const webhookBlocks = webhook === null ? [] : webhookDeliveryMetricsOf(webhook).map(renderMetric);
  return `${[...blocks, lastBlock, anchorBlock, ...ctiBlocks, ...slaBlocks, ...incidentBlocks, ...lifecycleBlocks, ...remediationBlocks, ...webhookBlocks].join('\n')}\n`;
}
