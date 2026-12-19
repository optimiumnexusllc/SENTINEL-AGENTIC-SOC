// Bandes de priorité (miroir du modèle §7 du dossier et de content/priority).
// Le portail n'affiche que la bande calculée par le backend ; ces utilitaires
// servent aussi de garde-fou (dériver/étiqueter) et sont testés.

export type Band = 'P1' | 'P2' | 'P3' | 'P4';

// Seuils de score (0..100). Littéraux nommés : exigé par les règles TS.
const P1_MIN = 80;
const P2_MIN = 60;
const P3_MIN = 40;

// SLA en jours par bande (§10).
const P1_SLA = 2;
const P2_SLA = 7;
const P3_SLA = 30;
const P4_SLA = 90;

const SLA_BY_BAND: Record<Band, number> = {
  P1: P1_SLA,
  P2: P2_SLA,
  P3: P3_SLA,
  P4: P4_SLA,
};

const LABEL_BY_BAND: Record<Band, string> = {
  P1: 'Critique',
  P2: 'Élevée',
  P3: 'Moyenne',
  P4: 'Basse',
};

// « tone » = intention sémantique (pas une couleur brute) ; la feuille de style
// mappe chaque tone sur des valeurs accessibles en clair et en sombre.
const TONE_BY_BAND: Record<Band, string> = {
  P1: 'danger',
  P2: 'warning',
  P3: 'caution',
  P4: 'neutral',
};

export function bandForScore(score: number): Band {
  if (score >= P1_MIN) return 'P1';
  if (score >= P2_MIN) return 'P2';
  if (score >= P3_MIN) return 'P3';
  return 'P4';
}

export function slaDaysForBand(band: Band): number {
  return SLA_BY_BAND[band];
}

export function labelForBand(band: Band): string {
  return LABEL_BY_BAND[band];
}

export function toneForBand(band: Band): string {
  return TONE_BY_BAND[band];
}
