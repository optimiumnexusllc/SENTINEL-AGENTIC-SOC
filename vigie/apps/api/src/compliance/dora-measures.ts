// COUVERTURE DES EXIGENCES DORA DE GESTION DU RISQUE TIC (chap. II, pertinentes pour un SOC)
// — DONNÉES CITÉES (EUR-Lex). Même schéma honnête que NIS2 (measures-coverage.ts) : chaque
// exigence reliée au CONTRÔLE TECHNIQUE DÉTERMINISTE réellement livré, statut honnête. DORA
// s'applique aux entités financières ; cette couverture sert leur due diligence TIC.
// Textes et intitulés vérifiés via Ansvar/EUR-Lex (DORA, CELEX 32022R2554) le 2026-12-31.

import {
  buildCoverage,
  COVERED,
  PARTIAL,
  type FrameworkCoverage,
  type Measure,
} from './measures-coverage';

const DORA_BASE_URL = 'https://eur-lex.europa.eu/eli/reg/2022/2554/oj#art_';

const MEASURES: readonly Measure[] = [
  {
    ref: 'art. 8',
    title: 'Identification (actifs TIC, risques, dépendances)',
    status: COVERED,
    controls: [
      'Gestion des actifs — inventaire du parc',
      'Détecteur de vulnérabilités — identification continue des risques TIC',
      'Posture réseau — cartographie de la surface d’administration',
    ],
    note: 'Inventaire et identification des risques assurés ; la classification annuelle formelle reste organisationnelle.',
  },
  {
    ref: 'art. 9',
    title: 'Protection et prévention',
    status: PARTIAL,
    controls: [
      'Isolation tenant RLS + RBAC — contrôle d’accès',
      'Playbook SOAR isolate_host — isolement des actifs affectés (confinement)',
    ],
    note: 'Contrôle d’accès et confinement orchestré en place ; chiffrement, gestion des changements et correctifs relèvent du déploiement.',
    path: 'Ajouter une gestion des changements tracée et le chiffrement des données au déploiement.',
  },
  {
    ref: 'art. 10',
    title: 'Détection (activités anormales, seuils d’alerte)',
    status: COVERED,
    controls: [
      'Détections corrélées SENTINEL (ATT&CK) + chaînes de corrélation XDR',
      'Seuils/critères déterministes déclenchant la réponse (SOAR)',
      'Surveillance continue et notification automatique (notifications)',
    ],
  },
  {
    ref: 'art. 11',
    title: 'Réponse et reprise',
    status: PARTIAL,
    controls: [
      'Playbooks SOAR gouvernés (réponse, confinement sous garde 4-eyes)',
      'Cycle de vie des incidents (enregistrement avant/pendant la perturbation)',
    ],
    note: 'Réponse orchestrée et traçabilité assurées ; les plans de continuité et la fonction de gestion de crise restent organisationnels.',
    path: 'Formaliser et tester les plans de continuité TIC et la fonction de gestion de crise.',
  },
  {
    ref: 'art. 12',
    title: 'Sauvegarde, restauration et reprise',
    status: PARTIAL,
    controls: [
      'Détection d’inhibition de restauration (T1490) — atteintes aux sauvegardes/clichés',
      'Playbook rançongiciel (confinement)',
    ],
    note: 'Détection des atteintes aux sauvegardes assurée ; les systèmes de sauvegarde et la redondance relèvent du déploiement.',
    path: 'Déployer des systèmes de sauvegarde redondants, testés périodiquement (segrégation physique/logique).',
  },
  {
    ref: 'art. 13',
    title: 'Apprentissage et évolution',
    status: COVERED,
    controls: [
      'Revue post-incident (résolution, case management)',
      'Persistance d’attaque — fréquence/type/évolution des incidents suivis dans le temps',
      'Tendance de la note + veille CTI — maturité cyber continue',
    ],
    note: 'Collecte, analyse et suivi de l’évolution du risque assurés ; les programmes de sensibilisation restent organisationnels.',
  },
  {
    ref: 'art. 17',
    title: 'Processus de gestion des incidents liés aux TIC',
    status: COVERED,
    controls: [
      'Détection → enregistrement → catégorisation/classification par priorité et gravité (SLA)',
      'Indicateurs d’alerte précoce (détections corrélées)',
      'Escalade (SOAR) et notification réglementaire (minuteur regtimer)',
    ],
  },
  {
    ref: 'art. 24',
    title: 'Tests de résilience opérationnelle numérique',
    status: COVERED,
    controls: [
      'BAS / pentest intégré (SENTINEL) — validation active des défenses',
      'Priorisation et remédiation des faiblesses révélées (gestion des vulnérabilités)',
    ],
    note: 'Tests techniques et remédiation assurés ; la gouvernance formelle du programme de tests reste organisationnelle.',
  },
];

/** Couverture déclarative des exigences DORA de gestion du risque TIC par la plateforme. */
export function doraMeasuresCoverage(): FrameworkCoverage {
  return buildCoverage('DORA', 'chap. II (art. 8-24)', `${DORA_BASE_URL}8`, MEASURES);
}
