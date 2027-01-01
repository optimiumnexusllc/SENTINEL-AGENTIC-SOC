// COUVERTURE DES MESURES DE GESTION DES RISQUES NIS2 (art. 21.2) — DONNÉES CITÉES (EUR-Lex).
// Distinct de la matrice des OBLIGATIONS DE SIGNALEMENT (regimes.ts, art. 23) : ici, on relie
// chacune des 10 mesures de sécurité exigées par l'art. 21(2)(a-j) aux CONTRÔLES TECHNIQUES
// DÉTERMINISTES réellement livrés par la plateforme, avec un statut HONNÊTE (schéma partagé
// measures-coverage.ts). Texte vérifié via Ansvar/EUR-Lex (NIS2, CELEX 32022L2555, art_21).

import {
  buildCoverage,
  COVERED,
  PARTIAL,
  OUT_OF_SCOPE,
  type FrameworkCoverage,
  type Measure,
} from './measures-coverage';

const NIS2_ART21_URL = 'https://eur-lex.europa.eu/eli/dir/2022/2555/oj#art_21';

const MEASURES: readonly Measure[] = [
  {
    ref: '21(2)(a)',
    title: 'Politiques d’analyse des risques et de sécurité des systèmes d’information',
    status: PARTIAL,
    controls: [
      'Carte de score déterministe A→F (scorecard) — mesure du risque reproductible',
      'Verdict de posture du tenant',
      'Couverture ATT&CK observée',
    ],
    note: 'Mesure et pilotage techniques du risque en place ; la politique écrite reste organisationnelle.',
    path: 'Formaliser la politique d’analyse des risques et de sécurité SI, adossée aux indicateurs déjà mesurés (scorecard, posture).',
  },
  {
    ref: '21(2)(b)',
    title: 'Gestion des incidents',
    status: COVERED,
    controls: [
      'Cycle de vie des incidents (SLA MTTA/MTTR, acquittement, résolution, case management)',
      'Détections corrélées SENTINEL (technique ATT&CK, IP source)',
      'Playbooks SOAR gouvernés (décision déterministe, approbation 4-eyes)',
    ],
  },
  {
    ref: '21(2)(c)',
    title: 'Continuité d’activité (sauvegarde, reprise) et gestion de crise',
    status: PARTIAL,
    controls: [
      'Détection d’inhibition de restauration (T1490) — suppression de clichés/sauvegardes',
      'Playbook rançongiciel (confinement sous garde)',
    ],
    note: 'Détection des atteintes aux sauvegardes assurée ; la sauvegarde/reprise et le plan de crise relèvent de l’exploitation.',
    path: 'Mettre en place une orchestration de sauvegarde/reprise et un plan de gestion de crise testé périodiquement.',
  },
  {
    ref: '21(2)(d)',
    title: 'Sécurité de la chaîne d’approvisionnement',
    status: PARTIAL,
    controls: [
      'Veille CTI (flux de renseignement sur les menaces)',
      'Gestion des vulnérabilités des composants (VEX — exploitabilité)',
    ],
    note: 'Renseignement et triage des vulnérabilités fournisseurs ; la gouvernance contractuelle reste organisationnelle.',
    path: 'Ajouter une évaluation de sécurité des fournisseurs à l’intake et exiger un SBOM contractuel.',
  },
  {
    ref: '21(2)(e)',
    title: 'Sécurité de l’acquisition, du développement et de la maintenance, y compris le traitement des vulnérabilités',
    status: COVERED,
    controls: [
      'Gestion des vulnérabilités (SLA de remédiation par bande P1–P4, registre d’acceptation, recalcul)',
      'VEX — statut d’exploitabilité des vulnérabilités',
    ],
  },
  {
    ref: '21(2)(f)',
    title: 'Politiques et procédures d’évaluation de l’efficacité des mesures',
    status: COVERED,
    controls: [
      'Tendance de la note (score live vs dernier instantané mensuel scellé)',
      'Rapports exécutifs mensuels figés et scellés (SHA-256) — preuve d’efficacité dans la durée',
      'BAS / pentest intégré (SENTINEL) — validation active des défenses',
    ],
  },
  {
    ref: '21(2)(g)',
    title: 'Pratiques d’hygiène informatique de base et formation à la cybersécurité',
    status: OUT_OF_SCOPE,
    controls: [],
    note: 'Mesure organisationnelle (sensibilisation et formation) — hors périmètre de la plateforme technique.',
  },
  {
    ref: '21(2)(h)',
    title: 'Politiques et procédures relatives à la cryptographie et, le cas échéant, au chiffrement',
    status: PARTIAL,
    controls: [
      'Sceau SHA-256 des rapports (intégrité, non-répudiation)',
      'Horodatage qualifié RFC 3161 des relevés',
      'Secrets en coffre (OpenBao) — jamais en clair dans le dépôt ni les logs',
    ],
    note: 'Intégrité et gestion des secrets en place ; le chiffrement des données au repos relève du déploiement.',
    path: 'Activer le chiffrement des données au repos au déploiement (clés gérées en coffre OpenBao).',
  },
  {
    ref: '21(2)(i)',
    title: 'Sécurité des ressources humaines, politiques de contrôle d’accès et gestion des actifs',
    status: COVERED,
    controls: [
      'Isolation tenant RLS + RBAC — contrôle d’accès vérifié (hors tenant → 404)',
      'Gestion des actifs (inventaire du parc)',
      'Posture réseau (surface d’administration mesurée et notée)',
    ],
    note: 'Contrôle d’accès et gestion des actifs assurés ; la sécurité RH reste organisationnelle.',
  },
  {
    ref: '21(2)(j)',
    title: 'Authentification multifacteur ou continue, communications sécurisées',
    status: PARTIAL,
    controls: [
      'Action SOAR enforce_mfa (authentification forte en réponse)',
      'Authentification OIDC (jetons signés, rôles)',
    ],
    note: 'MFA orchestrée en réponse et authentification OIDC en place ; les communications d’urgence sécurisées relèvent du déploiement.',
    path: 'Généraliser la MFA à tous les accès et déployer des canaux de communication d’urgence sécurisés.',
  },
];

/** Couverture déclarative des mesures NIS2 art. 21(2) par les contrôles de la plateforme. */
export function nis2MeasuresCoverage(): FrameworkCoverage {
  return buildCoverage('NIS2', 'art. 21(2)', NIS2_ART21_URL, MEASURES);
}
