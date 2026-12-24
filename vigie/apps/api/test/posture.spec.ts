import {
  buildPosture,
  ANCHOR_FRESH_THRESHOLD_SECONDS,
  type PostureInput,
  type PostureHead,
} from '../src/platform/posture';
import type { ChainVerifyResult } from '../src/platform/export-chain';

const NOW_MS = Date.parse('2026-12-24T18:00:00.000Z');
const SHA256_HEX_LEN = 64;
const KEY_ID_LEN = 16;
const HEAD_HASH = 'a'.repeat(SHA256_HEX_LEN);
const KEY_ID = 'b'.repeat(KEY_ID_LEN);
const ENTRY_COUNT = 3;
const SECONDS_WITHIN = 3600; // 1 h < seuil
const SECONDS_BEYOND = ANCHOR_FRESH_THRESHOLD_SECONDS + SECONDS_WITHIN;
const MS_PER_SECOND = 1000;

function okChain(total: number): ChainVerifyResult {
  return { ok: true, checked: total, total, broken_at: null, reason: null };
}

function brokenChain(): ChainVerifyResult {
  return { ok: false, checked: 1, total: ENTRY_COUNT, broken_at: '2', reason: 'empreinte incohérente' };
}

function fullHead(): PostureHead {
  return { head_hash: HEAD_HASH, count: ENTRY_COUNT, signed: true, key_id: KEY_ID, timestamped: true };
}

function anchorIso(agoSeconds: number): string {
  return new Date(NOW_MS - agoSeconds * MS_PER_SECOND).toISOString();
}

function input(over: Partial<PostureInput>): PostureInput {
  return {
    chain: okChain(ENTRY_COUNT),
    head: fullHead(),
    lastAnchorAt: anchorIso(SECONDS_WITHIN),
    nowMs: NOW_MS,
    ...over,
  };
}

describe('buildPosture', () => {
  it('verdict ok quand intègre, tête scellée+horodatée et ancrage frais', () => {
    const r = buildPosture(input({}));
    expect(r.verdict).toBe('ok');
    expect(r.findings).toHaveLength(0);
    expect(r.anchoring.fresh).toBe(true);
    expect(r.anchoring.age_seconds).toBe(SECONDS_WITHIN);
    expect(r.at).toBe(new Date(NOW_MS).toISOString());
  });

  it('verdict broken quand la chaîne est rompue, et constat portant le maillon fautif', () => {
    const r = buildPosture(input({ chain: brokenChain() }));
    expect(r.verdict).toBe('broken');
    expect(r.findings.some((f) => f.includes('2'))).toBe(true);
  });

  it('verdict degraded quand aucun ancrage abouti', () => {
    const r = buildPosture(input({ lastAnchorAt: null }));
    expect(r.verdict).toBe('degraded');
    expect(r.anchoring.age_seconds).toBeNull();
    expect(r.anchoring.fresh).toBe(false);
    expect(r.findings.some((f) => f.includes('aucun ancrage'))).toBe(true);
  });

  it('verdict degraded quand le dernier ancrage dépasse le seuil', () => {
    const r = buildPosture(input({ lastAnchorAt: anchorIso(SECONDS_BEYOND) }));
    expect(r.verdict).toBe('degraded');
    expect(r.anchoring.fresh).toBe(false);
    expect(r.anchoring.threshold_seconds).toBe(ANCHOR_FRESH_THRESHOLD_SECONDS);
  });

  it('verdict degraded quand la tête n\'est ni scellée ni horodatée', () => {
    const r = buildPosture(
      input({ head: { ...fullHead(), signed: false, key_id: null, timestamped: false } }),
    );
    expect(r.verdict).toBe('degraded');
    expect(r.findings.some((f) => f.includes('non scellée'))).toBe(true);
    expect(r.findings.some((f) => f.includes('non horodatée'))).toBe(true);
  });

  it('verdict ok pour un registre vide (rien à ancrer), sans fausse alarme', () => {
    const r = buildPosture(
      input({
        chain: okChain(0),
        head: { head_hash: null, count: 0, signed: false, key_id: null, timestamped: false },
        lastAnchorAt: null,
      }),
    );
    expect(r.verdict).toBe('ok');
    expect(r.findings).toEqual(['registre d\'export vide (rien à ancrer)']);
  });

  it('age plancher à 0 si l\'horodatage d\'ancrage est postérieur à maintenant', () => {
    const r = buildPosture(input({ lastAnchorAt: anchorIso(-SECONDS_WITHIN) }));
    expect(r.anchoring.age_seconds).toBe(0);
    expect(r.anchoring.fresh).toBe(true);
  });
});
