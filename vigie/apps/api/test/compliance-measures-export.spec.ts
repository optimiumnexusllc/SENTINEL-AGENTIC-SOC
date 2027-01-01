import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nis2MeasuresCoverage } from '../src/compliance/nis2-measures';
import { doraMeasuresCoverage } from '../src/compliance/dora-measures';
import { craMeasuresCoverage } from '../src/compliance/cra-measures';
import type { FrameworkCoverage } from '../src/compliance/measures-coverage';

// SSOT : les catalogues TS (NIS2/DORA/CRA) sont la source ; ce fichier JSON colocalisé avec
// le mémo ANSSI en est l'export. Ce spec est à la fois le GÉNÉRATEUR (EXPORT_MEASURES=1) et
// la GARDE anti-dérive (sinon) : le mémo Python lit le JSON, le JSON ne ment jamais sur les
// catalogues. Régénérer : EXPORT_MEASURES=1 npx jest compliance-measures-export.
const OUT = join(__dirname, '..', '..', '..', '..', 'docs', 'compliance', 'compliance-measures.json');
const JSON_INDENT = 2;

function exportCoverage(cov: FrameworkCoverage): object {
  return {
    framework: cov.framework,
    article: cov.article,
    url: cov.url,
    summary: cov.summary,
    measures: cov.measures.map((m) => ({
      ref: m.ref,
      title: m.title,
      status: m.status,
      controls: [...m.controls],
      note: m.note ?? null,
      path: m.path ?? null,
    })),
  };
}

function build(): object {
  return {
    generated_by: 'apps/api/test/compliance-measures-export.spec.ts',
    source: 'apps/api/src/compliance/{nis2,dora,cra}-measures.ts',
    frameworks: [nis2MeasuresCoverage(), doraMeasuresCoverage(), craMeasuresCoverage()].map(exportCoverage),
  };
}

describe('export des mesures de conformité (SSOT)', () => {
  if (process.env.EXPORT_MEASURES === '1') {
    it('régénère compliance-measures.json depuis les catalogues', () => {
      writeFileSync(OUT, `${JSON.stringify(build(), null, JSON_INDENT)}\n`, 'utf-8');
    });
  } else {
    it('compliance-measures.json est synchrone avec les catalogues (anti-dérive)', () => {
      const onDisk = JSON.parse(readFileSync(OUT, 'utf-8'));
      expect(onDisk).toEqual(build());
    });
  }
});
