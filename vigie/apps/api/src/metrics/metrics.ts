// Rendu des métriques au format d'exposition Prometheus (texte), en fonction
// PURE. N'expose que des COMPTES agrégés du parc — aucune donnée tenant. Une
// alerte se déclenche typiquement si vigie_parc_reports_unarchived > 0.
import type { ParcMetrics } from '../db/db.service';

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

/** Document d'exposition Prometheus pour la posture d'archivage du parc. */
export function renderParcMetrics(m: ParcMetrics): string {
  const blocks = metricsOf(m).map(renderMetric);
  // Horodatage de la dernière émission (0 si aucune) : alerte si trop ancien.
  const lastSeconds = m.lastAt === null ? 0 : Math.floor(m.lastAt.getTime() / MS_PER_SECOND);
  const lastBlock = [
    '# HELP vigie_report_issuance_last_timestamp_seconds Horodatage Unix de la dernière émission (0 si aucune)',
    '# TYPE vigie_report_issuance_last_timestamp_seconds gauge',
    `vigie_report_issuance_last_timestamp_seconds ${lastSeconds}`,
  ].join('\n');
  return `${[...blocks, lastBlock].join('\n')}\n`;
}
