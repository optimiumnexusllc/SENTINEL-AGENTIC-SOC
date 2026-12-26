import { buildPlatformHealth, type HealthInput } from '../src/platform/platform-health';
import { ANCHOR_FRESH_THRESHOLD_SECONDS } from '../src/platform/posture';

const NOW_MS = Date.parse('2026-12-26T09:00:00.000Z');
const MS_PER_SECOND = 1000;
const FRESH_AGO = 3600; // 1 h < seuil
const STALE_AGO = ANCHOR_FRESH_THRESHOLD_SECONDS + FRESH_AGO;
const SLA_OPEN = 20;
const SLA_DUE_SOON = 4;
const CTI_TOTAL = 10;
const STALE_TWO = 2;
const OVERDUE_THREE = 3;
const OVERDUE_FIVE = 5;
const STALE_ONE = 1;
const INC_OPEN = 6;
const OVERDUE_FOUR = 4;
const FRONTS_IN_FAULT = 4;

function anchorIso(agoSeconds: number): string {
  return new Date(NOW_MS - agoSeconds * MS_PER_SECOND).toISOString();
}

function healthy(over: Partial<HealthInput> = {}): HealthInput {
  return {
    lastAnchorAt: anchorIso(FRESH_AGO),
    cti: { total: CTI_TOTAL, stale: 0 },
    sla: { open: SLA_OPEN, overdue: 0, dueSoon: SLA_DUE_SOON },
    incidents: { open: INC_OPEN, overdue: 0, dueSoon: 0 },
    nowMs: NOW_MS,
    ...over,
  };
}

describe('buildPlatformHealth', () => {
  it('verdict ok quand les quatre fronts sont sains, sans constat', () => {
    const r = buildPlatformHealth(healthy());
    expect(r.verdict).toBe('ok');
    expect(r.findings).toHaveLength(0);
    expect(r.fronts.anchoring.fresh).toBe(true);
    expect(r.fronts.incidents.open).toBe(INC_OPEN);
    expect(r.at).toBe(new Date(NOW_MS).toISOString());
  });

  it('degraded quand l’ancrage est obsolète', () => {
    const r = buildPlatformHealth(healthy({ lastAnchorAt: anchorIso(STALE_AGO) }));
    expect(r.verdict).toBe('degraded');
    expect(r.fronts.anchoring.fresh).toBe(false);
    expect(r.findings.some((f) => f.includes('ancrage'))).toBe(true);
  });

  it('un parc jamais ancré n’est pas dégradé de ce seul fait', () => {
    const r = buildPlatformHealth(healthy({ lastAnchorAt: null }));
    expect(r.verdict).toBe('ok');
    expect(r.fronts.anchoring.age_seconds).toBeNull();
    expect(r.fronts.anchoring.fresh).toBe(false);
  });

  it('degraded quand un signal CTI est périmé', () => {
    const r = buildPlatformHealth(healthy({ cti: { total: CTI_TOTAL, stale: STALE_TWO } }));
    expect(r.verdict).toBe('degraded');
    expect(r.findings.some((f) => f.includes('CTI'))).toBe(true);
  });

  it('degraded quand une vulnérabilité dépasse son SLA', () => {
    const r = buildPlatformHealth(healthy({ sla: { open: SLA_OPEN, overdue: OVERDUE_THREE, dueSoon: SLA_DUE_SOON } }));
    expect(r.verdict).toBe('degraded');
    expect(r.findings.some((f) => f.includes('SLA'))).toBe(true);
    expect(r.fronts.sla.overdue).toBe(OVERDUE_THREE);
  });

  it('degraded quand un incident n’est pas acquitté dans les délais', () => {
    const r = buildPlatformHealth(healthy({ incidents: { open: INC_OPEN, overdue: OVERDUE_THREE, dueSoon: 0 } }));
    expect(r.verdict).toBe('degraded');
    expect(r.findings.some((f) => f.includes('incident'))).toBe(true);
    expect(r.fronts.incidents.overdue).toBe(OVERDUE_THREE);
  });

  it('cumule les constats des quatre fronts simultanément en défaut', () => {
    const r = buildPlatformHealth(
      healthy({
        lastAnchorAt: anchorIso(STALE_AGO),
        cti: { total: CTI_TOTAL, stale: STALE_ONE },
        sla: { open: SLA_OPEN, overdue: OVERDUE_FIVE, dueSoon: SLA_DUE_SOON },
        incidents: { open: INC_OPEN, overdue: OVERDUE_FOUR, dueSoon: 0 },
      }),
    );
    expect(r.verdict).toBe('degraded');
    expect(r.findings).toHaveLength(FRONTS_IN_FAULT);
  });
});
