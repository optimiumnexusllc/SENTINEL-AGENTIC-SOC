import { renderParcMetrics } from '../src/metrics/metrics';
import type { ParcMetrics } from '../src/db/db.service';

const TENANTS = 4;
const ISSUED = 3;
const ARCHIVED = 2;
const UNARCHIVED = 1;
const NEVER = 1;
const ISSUANCES = 7;
const CTI_TOTAL = 12;
const CTI_STALE = 3;
const SLA_OPEN = 32;
const SLA_OVERDUE = 3;
const SLA_DUE_SOON = 5;
const INC_OPEN = 7;
const INC_OVERDUE = 2;
const INC_DUE_SOON = 1;
const MS_PER_SECOND = 1000;
const LAST_ISO = '2026-12-23T10:00:00.000Z';

const SAMPLE: ParcMetrics = {
  tenants: TENANTS,
  issued: ISSUED,
  archived: ARCHIVED,
  unarchived: UNARCHIVED,
  neverIssued: NEVER,
  issuances: ISSUANCES,
  lastAt: new Date(LAST_ISO),
};

const EXPECTED_LAST_SECONDS = Math.floor(Date.parse(LAST_ISO) / MS_PER_SECOND);

describe('Rendu Prometheus de la posture d’archivage', () => {
  it('expose les compteurs du parc au format d’exposition', () => {
    const out = renderParcMetrics(SAMPLE);
    expect(out).toContain('# TYPE vigie_parc_reports_unarchived gauge');
    expect(out).toContain('vigie_parc_reports_unarchived 1'); // le signal d'alerte
    expect(out).toContain('vigie_parc_reports_archived 2');
    expect(out).toContain('vigie_parc_tenants 4');
    expect(out).toContain('vigie_report_issuance_total 7');
    expect(out).toContain(`vigie_report_issuance_last_timestamp_seconds ${EXPECTED_LAST_SECONDS}`);
    expect(out.endsWith('\n')).toBe(true);
  });

  it('rend 0 pour l’horodatage quand aucune émission n’existe', () => {
    const out = renderParcMetrics({ ...SAMPLE, issuances: 0, lastAt: null });
    expect(out).toContain('vigie_report_issuance_last_timestamp_seconds 0');
  });

  it('expose l’horodatage du dernier ancrage réussi', () => {
    const anchorAt = new Date(LAST_ISO);
    const out = renderParcMetrics(SAMPLE, anchorAt);
    expect(out).toContain('# TYPE vigie_anchor_last_success_timestamp_seconds gauge');
    expect(out).toContain(`vigie_anchor_last_success_timestamp_seconds ${EXPECTED_LAST_SECONDS}`);
  });

  it('rend 0 pour l’ancrage quand aucun ancrage réussi (défaut rétro-compatible)', () => {
    const out = renderParcMetrics(SAMPLE);
    expect(out).toContain('vigie_anchor_last_success_timestamp_seconds 0');
  });

  it('expose les compteurs de fraîcheur CTI quand ils sont fournis', () => {
    const anchorAt = new Date(LAST_ISO);
    const out = renderParcMetrics(SAMPLE, anchorAt, { total: CTI_TOTAL, stale: CTI_STALE });
    expect(out).toContain('# TYPE vigie_cti_signals_stale gauge');
    expect(out).toContain(`vigie_cti_signals_total ${CTI_TOTAL}`);
    expect(out).toContain(`vigie_cti_signals_stale ${CTI_STALE}`);
  });

  it('omet les compteurs CTI quand ils ne sont pas fournis (rétro-compatible)', () => {
    const out = renderParcMetrics(SAMPLE);
    expect(out).not.toContain('vigie_cti_signals_total');
  });

  it('expose les compteurs SLA du parc quand ils sont fournis', () => {
    const out = renderParcMetrics(SAMPLE, null, null, {
      open: SLA_OPEN,
      overdue: SLA_OVERDUE,
      dueSoon: SLA_DUE_SOON,
    });
    expect(out).toContain('# TYPE vigie_vulnerabilities_overdue gauge');
    expect(out).toContain(`vigie_vulnerabilities_open ${SLA_OPEN}`);
    expect(out).toContain(`vigie_vulnerabilities_overdue ${SLA_OVERDUE}`);
    expect(out).toContain(`vigie_vulnerabilities_due_soon ${SLA_DUE_SOON}`);
  });

  it('omet les compteurs SLA quand ils ne sont pas fournis (rétro-compatible)', () => {
    const out = renderParcMetrics(SAMPLE);
    expect(out).not.toContain('vigie_vulnerabilities_overdue');
  });

  it('expose les compteurs SLA d’acquittement des incidents quand ils sont fournis', () => {
    const out = renderParcMetrics(SAMPLE, null, null, null, {
      open: INC_OPEN,
      overdue: INC_OVERDUE,
      dueSoon: INC_DUE_SOON,
    });
    expect(out).toContain('# TYPE vigie_incidents_ack_overdue gauge');
    expect(out).toContain(`vigie_incidents_open ${INC_OPEN}`);
    expect(out).toContain(`vigie_incidents_ack_overdue ${INC_OVERDUE}`);
    expect(out).toContain(`vigie_incidents_ack_due_soon ${INC_DUE_SOON}`);
  });

  it('omet les compteurs SLA incident quand ils ne sont pas fournis (rétro-compatible)', () => {
    const out = renderParcMetrics(SAMPLE);
    expect(out).not.toContain('vigie_incidents_ack_overdue');
  });

  it('expose les compteurs de livraison webhook quand ils sont fournis', () => {
    const WH_ATTEMPTS = 42;
    const WH_FAILURES = 3;
    const WH_PENDING = 2;
    const WH_CONFIGURED = 5;
    const out = renderParcMetrics(SAMPLE, null, null, null, null, null, null, {
      attempts: WH_ATTEMPTS,
      failures: WH_FAILURES,
      pendingBackoff: WH_PENDING,
      webhooksConfigured: WH_CONFIGURED,
    });
    expect(out).toContain('# TYPE vigie_webhook_pending_backoff gauge');
    expect(out).toContain(`vigie_webhook_deliveries_total ${WH_ATTEMPTS}`);
    expect(out).toContain(`vigie_webhook_delivery_failures_total ${WH_FAILURES}`);
    expect(out).toContain(`vigie_webhook_pending_backoff ${WH_PENDING}`);
    expect(out).toContain(`vigie_webhook_configured_tenants ${WH_CONFIGURED}`);
  });

  it('omet les compteurs webhook quand ils ne sont pas fournis (rétro-compatible)', () => {
    const out = renderParcMetrics(SAMPLE);
    expect(out).not.toContain('vigie_webhook_deliveries_total');
  });
});
