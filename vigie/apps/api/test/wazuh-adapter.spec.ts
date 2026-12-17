import { normalize } from '../src/wazuh/wazuh.adapter';

const HIGH_CVSS = 9.8;
const LEVEL_CRITICAL = 12;
const LEVEL_MEDIUM = 7;

describe('normalize (adaptateur Wazuh)', () => {
  it('reconnaît une vulnérabilité (CVE + CVSS)', () => {
    const f = normalize({ agent: { id: 'a1' }, data: { vulnerability: { cve: 'CVE-2024-0001', cvss3_score: HIGH_CVSS } } });
    expect(f.kind).toBe('vulnerability');
    expect(f.agentId).toBe('a1');
    expect(f.cve).toBe('CVE-2024-0001');
    expect(f.cvss).toBe(HIGH_CVSS);
  });

  it('reconnaît une vulnérabilité via le groupe de règle', () => {
    const f = normalize({ agent: { id: 'a1' }, rule: { groups: ['vulnerability-detector'] } });
    expect(f.kind).toBe('vulnerability');
  });

  it('mappe un niveau élevé vers un incident S1', () => {
    const f = normalize({ agent: { id: 'a1' }, rule: { level: LEVEL_CRITICAL, description: 'brute force' } });
    expect(f.kind).toBe('incident');
    expect(f.severity).toBe('S1');
    expect(f.description).toBe('brute force');
  });

  it('mappe un niveau moyen vers un incident S3', () => {
    const f = normalize({ agent: { id: 'a1' }, rule: { level: LEVEL_MEDIUM } });
    expect(f.kind).toBe('incident');
    expect(f.severity).toBe('S3');
  });

  it('ne plante pas sur une alerte vide', () => {
    const f = normalize({});
    expect(f.agentId).toBeNull();
    expect(f.kind).toBe('incident');
    expect(f.severity).toBe('S4');
    expect(f.personalData).toBe(false);
  });

  it('marque les données personnelles depuis un groupe de conformité (RGPD)', () => {
    const f = normalize({ agent: { id: 'a1' }, rule: { level: LEVEL_CRITICAL, groups: ['gdpr', 'authentication_failures'] } });
    expect(f.kind).toBe('incident');
    expect(f.personalData).toBe(true);
  });
});
