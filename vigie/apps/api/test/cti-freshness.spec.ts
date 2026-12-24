import {
  ctiFreshness,
  isCtiStale,
  CTI_STALE_THRESHOLD_SECONDS,
} from '../src/cti/cti-freshness';

const NOW_MS = Date.parse('2026-12-24T18:00:00.000Z');
const MS_PER_SECOND = 1000;
const WITHIN_SECONDS = 3600; // 1 h < seuil
const BEYOND_SECONDS = CTI_STALE_THRESHOLD_SECONDS + WITHIN_SECONDS;

function iso(agoSeconds: number): string {
  return new Date(NOW_MS - agoSeconds * MS_PER_SECOND).toISOString();
}

describe('ctiFreshness', () => {
  it('signal récent : non périmé, âge calculé', () => {
    const f = ctiFreshness(iso(WITHIN_SECONDS), NOW_MS);
    expect(f.stale).toBe(false);
    expect(f.age_seconds).toBe(WITHIN_SECONDS);
    expect(f.as_of).toBe(iso(WITHIN_SECONDS));
  });

  it('signal au-delà du seuil : périmé', () => {
    const f = ctiFreshness(iso(BEYOND_SECONDS), NOW_MS);
    expect(f.stale).toBe(true);
    expect(f.age_seconds).toBe(BEYOND_SECONDS);
    expect(isCtiStale(iso(BEYOND_SECONDS), NOW_MS)).toBe(true);
  });

  it('exactement au seuil : non périmé (borne inclusive)', () => {
    const f = ctiFreshness(iso(CTI_STALE_THRESHOLD_SECONDS), NOW_MS);
    expect(f.stale).toBe(false);
  });

  it('signal absent : non périmé, âge null (absence ≠ péremption)', () => {
    const f = ctiFreshness(null, NOW_MS);
    expect(f.stale).toBe(false);
    expect(f.age_seconds).toBeNull();
    expect(f.as_of).toBeNull();
  });

  it('horodatage postérieur à maintenant : âge plancher à 0', () => {
    const f = ctiFreshness(iso(-WITHIN_SECONDS), NOW_MS);
    expect(f.age_seconds).toBe(0);
    expect(f.stale).toBe(false);
  });

  it('horodatage illisible : âge null, non périmé', () => {
    const f = ctiFreshness('pas-une-date', NOW_MS);
    expect(f.age_seconds).toBeNull();
    expect(f.stale).toBe(false);
  });
});
