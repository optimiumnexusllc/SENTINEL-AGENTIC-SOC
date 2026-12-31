import { canonicalContent, contentDigest, buildSeal } from '../src/compliance/seal';
import { nis2MeasuresCoverage } from '../src/compliance/nis2-measures';
import { doraMeasuresCoverage } from '../src/compliance/dora-measures';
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

describe('scellement du relevé — couvertures NIS2 + DORA incluses', () => {
  it('le contenu canonique scellé embarque les blocs NIS2 (art. 21.2) et DORA (chap. II)', () => {
    const canon = canonicalContent(matrix(), TENANT);
    expect(canon).toContain('NIS2 art. 21(2):');
    expect(canon).toContain('21(2)(b)=covered');
    expect(canon).toContain('21(2)(g)=out_of_scope');
    expect(canon).toContain('DORA chap. II (art. 8-24):');
    expect(canon).toContain('art. 10=covered');
    const n = nis2MeasuresCoverage().summary;
    expect(canon).toContain(`summary=covered:${n.covered}|partial:${n.partial}|out_of_scope:${n.out_of_scope}|total:${n.total}`);
    const d = doraMeasuresCoverage().summary;
    expect(canon).toContain(`summary=covered:${d.covered}|partial:${d.partial}|out_of_scope:${d.out_of_scope}|total:${d.total}`);
  });

  it('l’empreinte et le sceau dépendent des couvertures (toute altération casse le sceau)', () => {
    const canon = canonicalContent(matrix(), TENANT);
    const digest = contentDigest(canon);
    // Retirer les blocs de couverture change l'empreinte : elles sont bien scellées.
    const withoutCoverage = canon.split('\nNIS2 art. 21(2):')[0];
    expect(contentDigest(withoutCoverage)).not.toBe(digest);
    const seal = buildSeal(matrix(), TENANT, KEY);
    expect(seal.digest).toBe(digest);
    expect(seal.signed).toBe(true);
  });
});
