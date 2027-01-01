// Types PARTAGÉS de couverture d'un cadre réglementaire (mesures de sécurité → contrôles
// techniques de la plateforme), DONNÉES CITÉES (EUR-Lex). Un seul schéma pour NIS2 (art.
// 21.2) et DORA (chap. II), afin que l'endpoint, le portail et le scellement traitent tous
// les cadres de la même façon. Statut HONNÊTE : une mesure organisationnelle est marquée
// hors périmètre, jamais revendiquée (CLAUDE.md §3/§4). Pur, sans E/S.

export type MeasureStatus = 'covered' | 'partial' | 'out_of_scope';

export const COVERED: MeasureStatus = 'covered';
export const PARTIAL: MeasureStatus = 'partial';
export const OUT_OF_SCOPE: MeasureStatus = 'out_of_scope';

export interface Measure {
  // Référence d'AFFICHAGE de la mesure, déjà formatée (ex. « 21(2)(a) », « art. 10 »).
  readonly ref: string;
  // Intitulé de la mesure (repris du texte du cadre).
  readonly title: string;
  readonly status: MeasureStatus;
  // Contrôles concrets de la plateforme qui adressent la mesure (vide si hors périmètre).
  readonly controls: readonly string[];
  // Note d'honnêteté : ce qui est couvert, ce qui reste organisationnel / au déploiement.
  readonly note?: string;
  // Feuille de route : l'étape concrète qui ferait passer une mesure PARTIELLE à « couverte ».
  // Présente sur les mesures partielles ; absente sur les couvertes et les hors-périmètre.
  readonly path?: string;
}

export interface MeasuresSummary {
  readonly covered: number;
  readonly partial: number;
  readonly out_of_scope: number;
  readonly total: number;
}

export interface FrameworkCoverage {
  readonly framework: string;
  readonly article: string;
  readonly url: string;
  readonly measures: readonly Measure[];
  readonly summary: MeasuresSummary;
}

function countStatus(measures: readonly Measure[], status: MeasureStatus): number {
  return measures.filter((m) => m.status === status).length;
}

/** Résumé dérivé des mesures (aucun compte en dur → toujours cohérent avec la liste). */
export function summarize(measures: readonly Measure[]): MeasuresSummary {
  return {
    covered: countStatus(measures, COVERED),
    partial: countStatus(measures, PARTIAL),
    out_of_scope: countStatus(measures, OUT_OF_SCOPE),
    total: measures.length,
  };
}

/** Assemble une couverture de cadre à partir de ses mesures (résumé dérivé). */
export function buildCoverage(
  framework: string,
  article: string,
  url: string,
  measures: readonly Measure[],
): FrameworkCoverage {
  return { framework, article, url, measures, summary: summarize(measures) };
}

/**
 * Représentation CANONIQUE et déterministe d'une couverture, pour le scellement du relevé :
 * `<framework> art. ...:<ref>=<status>;...` + un résumé. Scellée avec le relevé → l'empreinte,
 * le sceau HMAC et le jeton RFC 3161 la couvrent ; toute altération casse le sceau.
 */
export function canonicalCoverage(cov: FrameworkCoverage): string {
  const measures = cov.measures.map((m) => `${m.ref}=${m.status}`).join(';');
  const s = cov.summary;
  return [
    `${cov.framework} ${cov.article}:${measures}`,
    `summary=covered:${s.covered}|partial:${s.partial}|out_of_scope:${s.out_of_scope}|total:${s.total}`,
  ].join('\n');
}
