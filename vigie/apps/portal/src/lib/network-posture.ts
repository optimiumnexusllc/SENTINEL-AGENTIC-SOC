import type { AdminSurface, NetworkPosture } from './types';

/**
 * Signal de posture réseau pour la tuile de score : traduit l'état de la surface
 * d'administration remonté par SENTINEL (ADMIN_CIDR) en un affichage WCAG-safe —
 * le sens passe par le TEXTE (label + détail), jamais la couleur seule. Pur et
 * déterministe ; boucle la visibilité SENTINEL → Vigie (pare-feu → posture portail).
 */

export interface NetworkPostureDisplay {
  tone: 'ok' | 'warn' | 'muted';
  label: string;
  detail: string;
}

const ADMIN_PORTS = 'SSH (22) et API (55000)';

function restrictedDetail(cidr: string | null): string {
  if (cidr !== null) return `${ADMIN_PORTS} limités à ${cidr}`;
  return `${ADMIN_PORTS} limités à la plage d'administration`;
}

const DISPLAY_BY_SURFACE: Record<AdminSurface, (cidr: string | null) => NetworkPostureDisplay> = {
  open: () => ({
    tone: 'warn',
    label: 'Surface admin ouverte à tous',
    detail: `${ADMIN_PORTS} exposés — à restreindre en production (ADMIN_CIDR)`,
  }),
  restricted: (cidr) => ({
    tone: 'ok',
    label: 'Surface admin restreinte',
    detail: restrictedDetail(cidr),
  }),
  unknown: () => ({
    tone: 'muted',
    label: 'Surface admin inconnue',
    detail: 'Posture réseau non remontée par la plateforme',
  }),
};

/**
 * Projette la posture réseau brute en un modèle d'affichage. Une surface inconnue
 * n'invente rien : elle est rendue explicitement comme non remontée.
 */
export function describeNetworkPosture(posture: NetworkPosture): NetworkPostureDisplay {
  const build = DISPLAY_BY_SURFACE[posture.admin_surface];
  return build(posture.admin_cidr);
}
