import type { MutationReason } from './api';

/**
 * Message de retour d'une décision 4-eyes, affiché après approuver/rejeter depuis la file.
 * EXHAUSTIF : chaque issue possible a un texte, et une issue inconnue retombe sur un message
 * générique -- jamais de bannière vide (CLAUDE.md §4 : pas d'échec silencieux). Pur et testable.
 *
 * La décision est idempotente par état côté API : rejouer la même décision renvoie « ok »
 * (replayed, sans double effet) ; décider dans l'autre sens après coup renvoie un conflit.
 */

export const APPROVAL_OK = 'ok';

const MESSAGES: Record<string, string> = {
  ok: 'Décision enregistrée.',
  forbidden: 'Rôle « responder » requis pour décider.',
  conflict: 'Action déjà décidée (ou dans un autre état) — aucun double effet.',
  not_found: 'Action introuvable ou déjà retirée de la file.',
  bad_request: 'Requête invalide.',
  error: 'Échec de la décision — réessayez.',
};

const GENERIC = 'Échec de la décision — réessayez.';

/**
 * Retourne le message pour un code d'issue ; jamais vide pour une issue connue, générique
 * sinon. Accepte une chaîne libre (vient de searchParams) : une valeur inattendue retombe
 * sur le message générique plutôt que sur une bannière vide.
 */
export function approvalFeedback(code: MutationReason | typeof APPROVAL_OK | string): string {
  return MESSAGES[code] ?? GENERIC;
}

/** true si l'issue est un succès (pour choisir la bannière ok vs avertissement). */
export function isApprovalOk(code: string): boolean {
  return code === APPROVAL_OK;
}
