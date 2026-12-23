// Vérification du registre CHAÎNÉ des exports, en fonction PURE. Recalcule la
// chaîne et détecte toute altération, insertion ou omission : la piste d'audit
// devient vérifiable, pas seulement protégée par les droits (append-only).
import { exportEntryHash, type ExportChainRow } from '../db/db.service';

export interface ChainVerifyResult {
  ok: boolean;
  checked: number; // nombre de maillons vérifiés avant un éventuel échec
  total: number;
  broken_at: string | null; // id de la ligne fautive, le cas échéant
  reason: string | null;
}

interface Acc {
  ok: boolean;
  checked: number;
  broken_at: string | null;
  reason: string | null;
}

/**
 * Vérifie une chaîne d'exports ordonnée par id croissant. Chaque maillon doit
 * référencer l'empreinte du précédent (`prev_hash`) ET son `entry_hash` doit
 * correspondre au recalcul. Une insertion/omission rompt le chaînage ; une
 * altération de contenu invalide l'empreinte de la ligne.
 */
export function verifyChain(rows: ExportChainRow[]): ChainVerifyResult {
  const result = rows.reduce<Acc>(
    (acc, row, i) => {
      if (!acc.ok) return acc;
      const prevHash = i === 0 ? null : rows[i - 1].entry_hash;
      if (row.prev_hash !== prevHash) {
        return { ok: false, checked: i, broken_at: row.id, reason: 'chaînage rompu (prev_hash ne pointe pas sur le maillon précédent)' };
      }
      const expected = exportEntryHash(prevHash, row);
      if (expected !== row.entry_hash) {
        return { ok: false, checked: i, broken_at: row.id, reason: 'empreinte de ligne invalide (contenu altéré)' };
      }
      return { ok: true, checked: i + 1, broken_at: null, reason: null };
    },
    { ok: true, checked: 0, broken_at: null, reason: null },
  );
  return { ...result, total: rows.length };
}
