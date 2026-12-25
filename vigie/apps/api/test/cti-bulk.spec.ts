import { parseCtiBatch, CTI_BATCH_MAX } from '../src/cti/cti-bulk';

const EPSS_VALID = 0.5;
const EPSS_TOO_HIGH = 1.5;
const OVER_MAX = CTI_BATCH_MAX + 1;
const TWO = 2;

function sig(cve: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { cve, ...extra };
}

describe('parseCtiBatch', () => {
  it('accepte un lot valide et normalise les champs', () => {
    const r = parseCtiBatch({ signals: [sig('CVE-2026-1', { kev: true, epss: EPSS_VALID }), sig('CVE-2026-2')] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.signals).toHaveLength(TWO);
    expect(r.signals[0]).toEqual({ cve: 'CVE-2026-1', kev: true, exploited: false, epss: EPSS_VALID });
    expect(r.signals[1]).toEqual({ cve: 'CVE-2026-2', kev: false, exploited: false, epss: null });
  });

  it('coupe les espaces de la cve', () => {
    const r = parseCtiBatch({ signals: [sig('  CVE-2026-3  ')] });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.signals[0].cve).toBe('CVE-2026-3');
  });

  it('rejette un corps sans tableau signals', () => {
    expect(parseCtiBatch({}).ok).toBe(false);
    expect(parseCtiBatch({ signals: 'x' }).ok).toBe(false);
    expect(parseCtiBatch(null).ok).toBe(false);
  });

  it('rejette un lot vide', () => {
    const r = parseCtiBatch({ signals: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('vide');
  });

  it('rejette un lot trop grand', () => {
    const many = Array.from({ length: OVER_MAX }, (_x, i) => sig(`CVE-2026-${i}`));
    const r = parseCtiBatch({ signals: many });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('trop grand');
  });

  it('rejette tout le lot si une cve manque, en citant l\'index', () => {
    const r = parseCtiBatch({ signals: [sig('CVE-2026-1'), { kev: true }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('élément 1');
  });

  it('rejette un epss hors de [0, 1]', () => {
    const r = parseCtiBatch({ signals: [sig('CVE-2026-1', { epss: EPSS_TOO_HIGH })] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('epss');
  });

  it('rejette une CVE en double dans le lot (déterminisme ON CONFLICT)', () => {
    const r = parseCtiBatch({ signals: [sig('CVE-2026-1'), sig('CVE-2026-1', { kev: true })] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('double');
  });
});
