import { buildTenantPosture } from '../src/dashboard/tenant-posture';

const OVERDUE_TWO = 2;
const OVERDUE_THREE = 3;

describe('buildTenantPosture', () => {
  it('verdict ok et aucun constat quand rien n’est en dépassement', () => {
    const p = buildTenantPosture(0, 0);
    expect(p.verdict).toBe('ok');
    expect(p.findings).toHaveLength(0);
    expect(p.sla_overdue).toBe(0);
    expect(p.incidents_overdue).toBe(0);
  });

  it('degraded et constat quand des vulnérabilités dépassent le SLA', () => {
    const p = buildTenantPosture(OVERDUE_TWO, 0);
    expect(p.verdict).toBe('degraded');
    expect(p.findings.some((f) => f.includes('vulnérabilité'))).toBe(true);
  });

  it('degraded et constat quand des incidents ne sont pas acquittés', () => {
    const p = buildTenantPosture(0, OVERDUE_THREE);
    expect(p.verdict).toBe('degraded');
    expect(p.findings.some((f) => f.includes('incident'))).toBe(true);
  });

  it('cumule les deux constats', () => {
    const p = buildTenantPosture(OVERDUE_TWO, OVERDUE_THREE);
    expect(p.verdict).toBe('degraded');
    expect(p.findings).toHaveLength(OVERDUE_TWO);
  });
});
