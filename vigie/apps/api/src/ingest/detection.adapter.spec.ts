import {
  normalizeDetection,
  severityFromOcsf,
  detectionIdempotencyKey,
  impliesPersonalDataBreach,
  impliesHighRiskToRights,
  breachNatureOf,
  type DetectionEnvelope,
} from './detection.adapter';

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
    expect(n.tactic).toBe('TA0006');
    expect(n.personalDataBreach).toBe(false); // pulvérisation != violation de données
  });

  it('marque une exfiltration comme probable violation de données (RGPD)', () => {
    const exfil: DetectionEnvelope = {
      tenant: 'corp',
      severity_id: SEV_CRITICAL,
      message: 'Correlation exfiltration',
      finding: { mitre: 'T1041', tactic: 'TA0010', rule_id: 'network_egress' },
      observables: [{ type: 'host', value: 'web01' }],
    };
    const n = normalizeDetection(exfil);
    expect(n.tactic).toBe('TA0010');
    expect(n.personalDataBreach).toBe(true);
  });

  it('dérive la violation de données de la tactique et des techniques d’exfiltration', () => {
    // Tactique d'exfiltration -> vrai, quelle que soit la technique.
    expect(impliesPersonalDataBreach('T9999', 'TA0010')).toBe(true);
    // Techniques d'exfiltration connues, sans tactique.
    expect(impliesPersonalDataBreach('T1567', null)).toBe(true);
    // Sous-technique : hérite du verdict de la technique parente.
    expect(impliesPersonalDataBreach('T1048.003', null)).toBe(true);
    // Hors exfiltration -> faux (pas de sur-déclenchement).
    expect(impliesPersonalDataBreach('T1110.003', 'TA0006')).toBe(false);
    expect(impliesPersonalDataBreach(null, null)).toBe(false);
  });

  it('reconnaît les atteintes à la disponibilité/intégrité comme violations (art. 4(12))', () => {
    // Destruction / rançongiciel / effacement -> violation (perte, destruction).
    expect(impliesPersonalDataBreach('T1485', null)).toBe(true); // destruction
    expect(impliesPersonalDataBreach('T1486', null)).toBe(true); // rançongiciel
    expect(impliesPersonalDataBreach('T1561.001', null)).toBe(true); // effacement (sous-tech.)
    // Altération de données -> violation (intégrité), mais pas « risque élevé » d'office.
    expect(impliesPersonalDataBreach('T1565', null)).toBe(true);
  });

  it('marque le risque élevé (art. 34) seulement pour la perte irréversible', () => {
    // Perte irréversible -> risque élevé pour les droits des personnes.
    expect(impliesHighRiskToRights('T1486')).toBe(true); // rançongiciel
    expect(impliesHighRiskToRights('T1485')).toBe(true); // destruction
    // Exfiltration et altération -> violation, mais risque élevé laissé à l'analyste.
    expect(impliesHighRiskToRights('T1041')).toBe(false); // exfiltration
    expect(impliesHighRiskToRights('T1565')).toBe(false); // altération
    expect(impliesHighRiskToRights('T1110.003')).toBe(false);
    expect(impliesHighRiskToRights(null)).toBe(false);
  });

  it('un rançongiciel est normalisé en violation à risque élevé (disponibilité)', () => {
    const ransomware: DetectionEnvelope = {
      tenant: 'corp',
      severity_id: SEV_CRITICAL,
      message: 'Donnees chiffrees pour impact',
      finding: { mitre: 'T1486', tactic: 'TA0040', rule_id: 'impact' },
      observables: [{ type: 'host', value: 'fs01' }],
    };
    const n = normalizeDetection(ransomware);
    expect(n.personalDataBreach).toBe(true);
    expect(n.highRiskToRights).toBe(true);
    expect(n.breachNature).toBe('availability');
  });

  it('dérive la nature de l’atteinte (confidentialité / disponibilité / intégrité)', () => {
    expect(breachNatureOf('T1041', 'TA0010')).toBe('confidentiality'); // exfiltration
    expect(breachNatureOf('T1567', null)).toBe('confidentiality');
    expect(breachNatureOf('T1485', null)).toBe('availability'); // destruction
    expect(breachNatureOf('T1486.001', null)).toBe('availability'); // sous-technique
    expect(breachNatureOf('T1565', null)).toBe('integrity'); // altération
    expect(breachNatureOf('T1110.003', 'TA0006')).toBeNull(); // hors atteinte données
    expect(breachNatureOf(null, null)).toBeNull();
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
