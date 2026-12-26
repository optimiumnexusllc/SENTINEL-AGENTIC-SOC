import {
  parseAuditLimit,
  AUDIT_DEFAULT_LIMIT,
  AUDIT_MAX_LIMIT,
} from '../src/audit/audit-query';

const VALID = 25;
const EXCESS = 100;
const OVER_MAX = AUDIT_MAX_LIMIT + EXCESS;
const ZERO = '0';
const NEGATIVE = '-5';

describe('parseAuditLimit', () => {
  it('défaut quand absente', () => {
    expect(parseAuditLimit(undefined)).toBe(AUDIT_DEFAULT_LIMIT);
  });

  it('défaut quand non numérique', () => {
    expect(parseAuditLimit('abc')).toBe(AUDIT_DEFAULT_LIMIT);
  });

  it('garde une valeur valide', () => {
    expect(parseAuditLimit(String(VALID))).toBe(VALID);
  });

  it('plafonne au maximum', () => {
    expect(parseAuditLimit(String(OVER_MAX))).toBe(AUDIT_MAX_LIMIT);
  });

  it('ramène 0 et le négatif au minimum (1)', () => {
    expect(parseAuditLimit(ZERO)).toBe(1);
    expect(parseAuditLimit(NEGATIVE)).toBe(1);
  });
});
