import { canonicalContent, contentDigest, buildSeal } from '../src/compliance/seal';
import { nis2MeasuresCoverage } from '../src/compliance/nis2-measures';
import type { ComplianceMatrix } from '../src/compliance/compliance.service';

const TENANT = 'tenant-x';
const KEY = 'test-key';

function matrix(): ComplianceMatrix {
  return {
    declared: true,
    profile: { is_manufacturer: false, is_essential_entity: true, is_financial_entity: false },
    regimes: [],
  };
}

describe('scellement du relevé — couverture NIS2 incluse', () => {
  it('le contenu canonique scellé embarque le bloc NIS2 art. 21.2 (points a..j + résumé)', () => {
    const canon = canonicalContent(matrix(), TENANT);
    expect(canon).toContain('nis2_art21:');
    expect(canon).toContain('b=covered');
    expect(canon).toContain('g=out_of_scope');
    const s = nis2MeasuresCoverage().summary;
    expect(canon).toContain(`nis2_summary=covered:${s.covered}|partial:${s.partial}|out_of_scope:${s.out_of_scope}|total:${s.total}`);
  });

  it('l’empreinte et le sceau dépendent de la couverture NIS2 (toute altération casse le sceau)', () => {
    const canon = canonicalContent(matrix(), TENANT);
    const digest = contentDigest(canon);
    // Si l'on retire le bloc NIS2 du contenu, l'empreinte change : la couverture est bien scellée.
    const withoutNis2 = canon.split('\nnis2_art21:')[0];
    expect(contentDigest(withoutNis2)).not.toBe(digest);
    // Le sceau HMAC est posé sur cette empreinte (qui couvre la NIS2).
    const seal = buildSeal(matrix(), TENANT, KEY);
    expect(seal.digest).toBe(digest);
    expect(seal.signed).toBe(true);
  });
});
