import { describe, expect, it } from 'vitest';
import { renderPostureMarkdown } from '@/lib/posture-report';
import type { PostureReport } from '@/lib/types';

const THRESHOLD_SECONDS = 172800;
const AGE_SECONDS = 3600;
const HEAD_COUNT = 3;

function okReport(over: Partial<PostureReport> = {}): PostureReport {
  return {
    at: '2026-12-24T18:00:00.000Z',
    verdict: 'ok',
    chain: { ok: true, checked: HEAD_COUNT, total: HEAD_COUNT, broken_at: null, reason: null },
    head: { head_hash: 'abc', count: HEAD_COUNT, signed: true, key_id: 'abcd1234abcd1234', timestamped: true },
    anchoring: { last_success_at: '2026-12-24T17:00:00.000Z', age_seconds: AGE_SECONDS, fresh: true, threshold_seconds: THRESHOLD_SECONDS },
    findings: [],
    ...over,
  };
}

describe('renderPostureMarkdown', () => {
  it('rend un verdict OK et aucun écart', () => {
    const md = renderPostureMarkdown(okReport());
    expect(md).toContain('# Vigie — posture de conformité');
    expect(md).toContain('**Verdict : OK');
    expect(md).toContain('_Aucun écart constaté._');
    expect(md).toContain('scripts/verify-anchor.sh');
  });

  it('liste les constats et reflète un verdict dégradé', () => {
    const md = renderPostureMarkdown(
      okReport({
        verdict: 'degraded',
        anchoring: { last_success_at: null, age_seconds: null, fresh: false, threshold_seconds: THRESHOLD_SECONDS },
        findings: ['aucun ancrage WORM abouti'],
      }),
    );
    expect(md).toContain('**Verdict : DÉGRADÉE');
    expect(md).toContain('- aucun ancrage WORM abouti');
    expect(md).toContain('Dernier ancrage abouti : jamais');
    expect(md).toContain('Ancienneté : jamais');
  });

  it('porte la rupture de chaîne dans un verdict rompu', () => {
    const md = renderPostureMarkdown(
      okReport({
        verdict: 'broken',
        chain: { ok: false, checked: 1, total: HEAD_COUNT, broken_at: '2', reason: 'empreinte incohérente' },
        findings: ['chaîne rompue à 2 (empreinte incohérente)'],
      }),
    );
    expect(md).toContain('**Verdict : ROMPUE');
    expect(md).toContain('Rupture : 2 (empreinte incohérente)');
  });
});
