// Catalogue des régimes réglementaires et de leurs échéances de signalement,
// DONNÉES CITÉES (EUR-Lex). Les délais sont des chaînes reprises du texte des
// actes — pas de calcul ici (le calcul par incident reste au service regtimer,
// source unique). La matrice in-produit DÉRIVE l'applicabilité du profil déclaré
// du tenant ; elle ne réinvente pas les échéances.

export type RegimeTrigger = 'manufacturer' | 'essential_entity' | 'financial_entity' | 'personal_data';

export interface RegimeDeadline {
  label: string; // ex. « Alerte précoce »
  within: string; // ex. « ≤ 24 h » (verbatim du texte, non calculé)
}

export interface Regime {
  id: string;
  framework: string; // CRA, NIS2, RGPD, DORA
  article: string;
  title: string;
  url: string; // EUR-Lex ELI
  trigger: RegimeTrigger;
  basis: string; // pourquoi ce régime s'applique
  deadlines: RegimeDeadline[];
}

// Source : COMPLIANCE-MATRIX.md (textes vérifiés via Ansvar/EUR-Lex 2026-12-22).
export const REGIMES: readonly Regime[] = [
  {
    id: 'cra-14',
    framework: 'CRA',
    article: 'art. 14',
    title: 'Obligations de signalement des fabricants (vulnérabilité activement exploitée)',
    url: 'https://eur-lex.europa.eu/eli/reg/2024/2847/oj#art_14',
    trigger: 'manufacturer',
    basis: 'Le tenant est déclaré fabricant de produit comportant des éléments numériques.',
    deadlines: [
      { label: 'Alerte précoce', within: '≤ 24 h' },
      { label: 'Notification de la vulnérabilité', within: '≤ 72 h' },
      { label: 'Rapport final', within: '≤ 14 j après correctif' },
    ],
  },
  {
    id: 'nis2-23',
    framework: 'NIS2',
    article: 'art. 23',
    title: 'Obligations de signalement des incidents importants',
    url: 'https://eur-lex.europa.eu/eli/dir/2022/2555/oj#art_23',
    trigger: 'essential_entity',
    basis: 'Le tenant est déclaré entité essentielle ou importante.',
    deadlines: [
      { label: 'Alerte précoce', within: '≤ 24 h' },
      { label: 'Notification d’incident', within: '≤ 72 h' },
      { label: 'Rapport final', within: '≤ 1 mois' },
    ],
  },
  {
    id: 'dora-19',
    framework: 'DORA',
    article: 'art. 19',
    title: 'Signalement des incidents liés aux TIC majeurs',
    url: 'https://eur-lex.europa.eu/eli/reg/2022/2554/oj#art_19',
    trigger: 'financial_entity',
    basis: 'Le tenant est déclaré entité financière.',
    deadlines: [
      { label: 'Notification initiale', within: 'délai fixé par les normes techniques (art. 20)' },
      { label: 'Rapport intermédiaire', within: 'au changement de statut' },
      { label: 'Rapport final', within: 'analyse de cause achevée' },
    ],
  },
  {
    id: 'gdpr-33',
    framework: 'RGPD',
    article: 'art. 33',
    title: 'Notification d’une violation de données à l’autorité de contrôle',
    url: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj#art_33',
    trigger: 'personal_data',
    basis: 'S’applique dès qu’un incident implique des données à caractère personnel.',
    deadlines: [
      { label: 'Notification à l’autorité', within: '≤ 72 h' },
      { label: 'Documentation de la violation', within: 'tenue à disposition' },
    ],
  },
];
