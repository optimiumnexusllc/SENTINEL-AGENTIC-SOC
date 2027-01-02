import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildChainCoverage } from '@/lib/correlation-chains';
import type { DetectionItem } from '@/lib/types';

/**
 * Contrat de parite console <-> portail. La couverture observee a deux implementations :
 * coverage() (Python, console `sentinel-scale chains --detections`) et buildChainCoverage()
 * (TS, ce portail). Une golden fixture partagee fige des detections + un now_ms et les
 * compteurs attendus. Ce test (cote portail) et son jumeau Python lisent LA MEME fixture :
 * toute divergence future d'un des deux cotes casse un test.
 */

interface NeutralDetection {
  mitre: string | null;
  ts_ms: number | null;
}

interface ExpectedRow {
  count: number;
  count7d: number;
  count30d: number;
  active: boolean;
}

interface Fixture {
  now_ms: number;
  detections: readonly NeutralDetection[];
  expected: Record<string, ExpectedRow>;
}

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE_PATH = join(HERE, '..', '..', '..', '..', 'scale', 'tests', 'fixtures', 'coverage-parity.json');
const fixture = JSON.parse(readFileSync(FIXTURE_PATH, 'utf-8')) as Fixture;

function toDetection(det: NeutralDetection, index: number): DetectionItem {
  const awareAt = det.ts_ms === null ? null : new Date(det.ts_ms).toISOString();
  return {
    id: `fx-${index}`, ref: 'INC-1', severity: 'high', mitre: det.mitre,
    source_ip: null, status: 'open', ack_status: 'new', aware_at: awareAt,
  };
}

describe('parité couverture console <-> portail', () => {
  it('buildChainCoverage reproduit les compteurs de la golden fixture', () => {
    const detections = fixture.detections.map(toDetection);
    const rows = buildChainCoverage(detections, fixture.now_ms);
    const got: Record<string, ExpectedRow> = {};
    rows.forEach((r) => {
      got[r.id] = { count: r.count, count7d: r.count7d, count30d: r.count30d, active: r.active };
    });
    expect(got).toEqual(fixture.expected);
  });

  it('la fixture enumere exactement les chaines du portail', () => {
    const ids = buildChainCoverage([]).map((r) => r.id).sort();
    const fixtureIds = Object.keys(fixture.expected).sort();
    expect(fixtureIds).toEqual(ids);
  });
});
