import { exportEntryHash, type ExportChainRow } from '../src/db/db.service';
import { verifyChain } from '../src/platform/export-chain';

// Construit une chaîne valide de n maillons (comme recordExport l'écrirait).
function chain(n: number): ExportChainRow[] {
  const base = Array.from({ length: n }, (_, i) => ({
    id: String(i + 1),
    actor: `u-${i}`,
    index_digest: `idx-${i}`,
    reports: i,
    manifest_digest: i % MODULO === 0 ? `man-${i}` : null,
    at: `2026-12-23T20:0${i}:00.000Z`,
  }));
  return base.reduce<ExportChainRow[]>((acc, row) => {
    const prevHash = acc.length === 0 ? null : acc[acc.length - 1].entry_hash;
    const entry_hash = exportEntryHash(prevHash, row);
    return [...acc, { ...row, prev_hash: prevHash, entry_hash }];
  }, []);
}

const THREE = 3;
const MODULO = 2;
const TAMPERED_REPORTS = 999;

describe('Registre chaîné des exports — vérification', () => {
  it('valide une chaîne intègre', () => {
    const r = verifyChain(chain(THREE));
    expect(r.ok).toBe(true);
    expect(r.checked).toBe(THREE);
    expect(r.total).toBe(THREE);
    expect(r.broken_at).toBeNull();
  });

  it('accepte une chaîne vide', () => {
    expect(verifyChain([]).ok).toBe(true);
  });

  it('détecte une altération de contenu (empreinte de ligne invalide)', () => {
    const rows = chain(THREE);
    rows[1] = { ...rows[1], reports: TAMPERED_REPORTS }; // on falsifie sans recalculer l'empreinte
    const r = verifyChain(rows);
    expect(r.ok).toBe(false);
    expect(r.broken_at).toBe('2');
    expect(r.reason).toContain('empreinte de ligne invalide');
  });

  it('détecte une omission (maillon retiré -> chaînage rompu)', () => {
    const rows = chain(THREE);
    const truncated = [rows[0], rows[2]]; // on retire le maillon du milieu
    const r = verifyChain(truncated);
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('chaînage rompu');
  });

  it('détecte une insertion (maillon injecté dont prev_hash ne suit pas)', () => {
    const rows = chain(THREE);
    const forged: ExportChainRow = {
      id: '99',
      actor: 'pirate',
      index_digest: 'faux',
      reports: 0,
      manifest_digest: null,
      at: '2026-12-23T20:01:30.000Z',
      prev_hash: 'inconnu',
      entry_hash: 'inconnu',
    };
    const injected = [rows[0], forged, rows[1], rows[2]];
    const r = verifyChain(injected);
    expect(r.ok).toBe(false);
    expect(r.broken_at).toBe('99');
  });
});
