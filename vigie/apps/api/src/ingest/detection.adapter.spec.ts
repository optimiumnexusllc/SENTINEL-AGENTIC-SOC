import { normalizeDetection, severityFromOcsf, detectionIdempotencyKey, type DetectionEnvelope } from './detection.adapter';

const SEV_CRITICAL = 5;
const SEV_FATAL = 6;
const SEV_HIGH = 4;
const SEV_MEDIUM = 3;
const SEV_LOW = 2;

const SPRAY: DetectionEnvelope = {
  tenant: 'Corp',
  severity_id: SEV_HIGH,
  message: 'Correlation pulverisation',
  finding: { mitre: 'T1110.003', tactic: 'TA0006', rule_id: 'authentication_failed' },
  observables: [{ type: 'ip', value: '203.0.113.5' }],
  metadata: { product: { feature: 'Correlation' } },
};

describe('detection.adapter', () => {
  it('mappe la sévérité OCSF vers S1..S4', () => {
    expect(severityFromOcsf(SEV_FATAL)).toBe('S1');
    expect(severityFromOcsf(SEV_CRITICAL)).toBe('S1');
    expect(severityFromOcsf(SEV_HIGH)).toBe('S2');
    expect(severityFromOcsf(SEV_MEDIUM)).toBe('S3');
    expect(severityFromOcsf(SEV_LOW)).toBe('S4');
    expect(severityFromOcsf(undefined)).toBe('S3');
  });

  it('normalise une détection de pulvérisation', () => {
    const n = normalizeDetection(SPRAY);
    expect(n.tenantSlug).toBe('corp'); // slug normalisé (minuscule)
    expect(n.severity).toBe('S2');
    expect(n.mitre).toBe('T1110.003');
    expect(n.sourceIp).toBe('203.0.113.5');
    expect(n.ref).toBe('SENTINEL-T1110.003-203.0.113.5');
    // Groupes pour le mapping SOAR : rule_id + technique.
    expect(n.ruleGroups).toEqual(['authentication_failed', 'T1110.003']);
    expect(n.feature).toBe('Correlation');
  });

  it('reste robuste sur une enveloppe minimale', () => {
    const n = normalizeDetection({});
    expect(n.tenantSlug).toBe('default');
    expect(n.severity).toBe('S3');
    expect(n.mitre).toBeNull();
    expect(n.ref).toBe('SENTINEL-na-na');
    expect(n.ruleGroups).toEqual([]);
  });

  it('dérive une clé d’idempotence stable et sensible au contenu', () => {
    expect(detectionIdempotencyKey(SPRAY)).toBe(detectionIdempotencyKey({ ...SPRAY }));
    expect(detectionIdempotencyKey(SPRAY)).not.toBe(detectionIdempotencyKey({ ...SPRAY, severity_id: SEV_CRITICAL }));
  });
});
