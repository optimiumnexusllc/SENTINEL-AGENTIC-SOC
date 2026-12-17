// Port TypeScript du score de priorité composite (dossier §7), miroir de
// packages/content/vex.py::priority_score. Latence par alerte -> réécrit en TS
// (cf. ADR 0001). Les deux implémentations doivent rester synchronisées ;
// test/priority.spec.ts vérifie les mêmes vecteurs que le test Python.

export type Band = 'P1' | 'P2' | 'P3' | 'P4';
export type Criticality = 'faible' | 'moyenne' | 'haute' | 'vitale';
export type Exposure = 'internet' | 'interne-etendu' | 'segment-isole' | 'local';

const W_EXPLOIT = 0.35;
const W_SEVERITY = 0.25;
const W_CRITICALITY = 0.2;
const W_EXPOSURE = 0.2;
const SCORE_MAX = 100;
const CVSS_MAX = 10;
const BAND_P1_MIN = 80;
const BAND_P2_MIN = 60;
const BAND_P3_MIN = 40;

// Poids de criticité d'actif (C) et d'exposition (X).
const CRIT_FAIBLE = 0.25;
const CRIT_MOYENNE = 0.5;
const CRIT_HAUTE = 0.75;
const CRIT_VITALE = 1;
const EXPO_INTERNET = 1;
const EXPO_INTERNE_ETENDU = 0.6;
const EXPO_SEGMENT_ISOLE = 0.3;
const EXPO_LOCAL = 0.1;
const DEFAULT_CRIT_W = CRIT_MOYENNE;
const DEFAULT_EXPO_W = EXPO_INTERNE_ETENDU;

// Délais de correction (jours) par bande.
const SLA_P1 = 2;
const SLA_P2 = 7;
const SLA_P3 = 30;
const SLA_P4 = 90;

const CRIT_W: Record<Criticality, number> = {
  faible: CRIT_FAIBLE, moyenne: CRIT_MOYENNE, haute: CRIT_HAUTE, vitale: CRIT_VITALE,
};
const EXPO_W: Record<Exposure, number> = {
  internet: EXPO_INTERNET, 'interne-etendu': EXPO_INTERNE_ETENDU,
  'segment-isole': EXPO_SEGMENT_ISOLE, local: EXPO_LOCAL,
};

export const SLA_DAYS: Record<Band, number> = { P1: SLA_P1, P2: SLA_P2, P3: SLA_P3, P4: SLA_P4 };

export interface PriorityInput {
  cvss?: number | null;
  epss?: number | null;
  kev?: boolean;
  exploited?: boolean;
  criticality?: Criticality;
  exposure?: Exposure;
  componentActive?: boolean;
}

function finite(v: number | null | undefined): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function clamp01(v: number): number {
  return Math.min(Math.max(v, 0), 1);
}

const DROP: Record<Band, Band> = { P1: 'P2', P2: 'P3', P3: 'P4', P4: 'P4' };

export function priorityScore(input: PriorityInput): { score: number; band: Band } {
  const criticality: Criticality = input.criticality ?? 'moyenne';
  const exposure: Exposure = input.exposure ?? 'interne-etendu';
  const e = clamp01(input.kev || input.exploited ? 1 : finite(input.epss));
  const s = clamp01(finite(input.cvss) / CVSS_MAX);
  const c = CRIT_W[criticality] ?? DEFAULT_CRIT_W;
  const x = EXPO_W[exposure] ?? DEFAULT_EXPO_W;
  const score = Math.round(SCORE_MAX * (W_EXPLOIT * e + W_SEVERITY * s + W_CRITICALITY * c + W_EXPOSURE * x));

  let band: Band;
  if (score >= BAND_P1_MIN) band = 'P1';
  else if (score >= BAND_P2_MIN) band = 'P2';
  else if (score >= BAND_P3_MIN) band = 'P3';
  else band = 'P4';

  if (input.kev && exposure === 'internet') band = 'P1';            // dépassement : KEV + Internet
  else if (input.componentActive === false) band = DROP[band];      // composant inactif
  return { score, band };
}
