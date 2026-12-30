import { describe, expect, it } from 'vitest';
import { describeNetworkPosture } from '@/lib/network-posture';
import type { NetworkPosture } from '@/lib/types';

describe('describeNetworkPosture', () => {
  it('surface ouverte -> ton warn + texte explicite (sens hors couleur)', () => {
    const open: NetworkPosture = { admin_surface: 'open', admin_cidr: null };
    const d = describeNetworkPosture(open);
    expect(d.tone).toBe('warn');
    expect(d.label).toContain('ouverte à tous');
    expect(d.detail).toContain('à restreindre');
  });

  it('surface restreinte avec plage -> ton ok + la plage citée', () => {
    const restricted: NetworkPosture = { admin_surface: 'restricted', admin_cidr: '203.0.113.0/24' };
    const d = describeNetworkPosture(restricted);
    expect(d.tone).toBe('ok');
    expect(d.label).toContain('restreinte');
    expect(d.detail).toContain('203.0.113.0/24');
  });

  it('surface restreinte sans plage -> libellé générique, pas d’invention', () => {
    const restricted: NetworkPosture = { admin_surface: 'restricted', admin_cidr: null };
    const d = describeNetworkPosture(restricted);
    expect(d.tone).toBe('ok');
    expect(d.detail).toContain("plage d'administration");
    expect(d.detail).not.toContain('null');
  });

  it('surface inconnue -> rendue explicitement, ton neutre', () => {
    const unknown: NetworkPosture = { admin_surface: 'unknown', admin_cidr: null };
    const d = describeNetworkPosture(unknown);
    expect(d.tone).toBe('muted');
    expect(d.label).toContain('inconnue');
    expect(d.detail).toContain('non remontée');
  });
});
