import { describe, expect, it } from 'vitest';
import { approvalFeedback, isApprovalOk, APPROVAL_OK } from '@/lib/approval-feedback';
import type { MutationReason } from '@/lib/api';

describe('approvalFeedback', () => {
  it('donne un message pour chaque issue connue (jamais vide — §4)', () => {
    const codes: (MutationReason | typeof APPROVAL_OK)[] = [
      'ok',
      'forbidden',
      'conflict',
      'not_found',
      'bad_request',
      'error',
    ];
    codes.forEach((c) => {
      const msg = approvalFeedback(c);
      expect(typeof msg).toBe('string');
      expect(msg.length).toBeGreaterThan(0);
    });
  });

  it('retombe sur un message générique pour un code inconnu', () => {
    const msg = approvalFeedback('mystere' as MutationReason);
    expect(msg.length).toBeGreaterThan(0);
  });

  it('distingue le succès de l’échec pour le choix de bannière', () => {
    expect(isApprovalOk('ok')).toBe(true);
    expect(isApprovalOk('conflict')).toBe(false);
  });

  it('nomme explicitement l’absence de double effet sur conflit (idempotence)', () => {
    expect(approvalFeedback('conflict')).toContain('aucun double effet');
  });
});
