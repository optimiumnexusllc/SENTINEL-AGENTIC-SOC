// COUVERTURE DES EXIGENCES ESSENTIELLES CRA (Cyber Resilience Act, Annexe I) — DONNEES CITEES.
// Le CRA s'applique au PRODUIT lui-meme (SENTINEL-AGENTIC-SOC / Vigie est un produit comportant
// des elements numeriques) : cette couverture relie les exigences de securite essentielles
// (Annexe I, Partie I proprietes du produit ; Partie II traitement des vulnerabilites) aux
// CONTROLES D'INGENIERIE reellement livres, avec un statut honnete (measures-coverage).
// Une exigence relevant d'une politique organisationnelle est marquee hors perimetre, pas
// revendiquee (CLAUDE.md §3/§4). Textes verifies via Ansvar/EUR-Lex (CRA, CELEX 32024R2847,
// Annexe I) le 2027-01-01.

import {
  buildCoverage,
  COVERED,
  PARTIAL,
  OUT_OF_SCOPE,
  type FrameworkCoverage,
  type Measure,
} from './measures-coverage';

const CRA_ANNEX1_URL = 'https://eur-lex.europa.eu/eli/reg/2024/2847/oj';

const MEASURES: readonly Measure[] = [
  {
    ref: 'I.2(a)',
    title: 'Mise sur le marché sans vulnérabilité exploitable connue',
    status: PARTIAL,
    controls: [
      'Gestion des vulnérabilités (scan Trivy, bandes de sévérité)',
      'VEX — statut d’exploitabilité',
    ],
    note: 'Détection et triage assurés ; l’absence garantie de vulnérabilité exploitable au moment du build relève de la chaîne de release.',
    path: 'Ajouter une barrière de release bloquante sur toute vulnérabilité exploitable connue (CI).',
  },
  {
    ref: 'I.2(b)',
    title: 'Configuration sécurisée par défaut',
    status: COVERED,
    controls: [
      'Installeur durci par défaut (pare-feu UFW, ADMIN_CIDR, verrouillage automatique)',
      'Posture réseau mesurée et notée dès l’installation',
    ],
  },
  {
    ref: 'I.2(d)',
    title: 'Protection contre l’accès non autorisé et signalement',
    status: COVERED,
    controls: [
      'Isolation tenant RLS + RBAC, authentification OIDC',
      'Détection des accès non autorisés (T1078 comptes valides, T1110 force brute) et signalement en incident',
    ],
  },
  {
    ref: 'I.2(f)',
    title: 'Intégrité des données et signalement des corruptions',
    status: PARTIAL,
    controls: [
      'Sceau SHA-256 + horodatage RFC 3161 des relevés (intégrité, non-répudiation)',
      'Détection de manipulation / effacement d’indicateurs (T1070)',
    ],
    note: 'Intégrité des artefacts scellés et détection des atteintes en place ; l’intégrité de bout en bout des données au repos relève du déploiement.',
    path: 'Étendre le contrôle d’intégrité et le signalement de corruption aux données métier au repos.',
  },
  {
    ref: 'I.2(j)',
    title: 'Limitation de la surface d’attaque, interfaces externes comprises',
    status: COVERED,
    controls: [
      'Posture réseau — surface d’administration mesurée, notée et remontée',
      'Pare-feu UFW restreignant SSH 22 + API 55000 à ADMIN_CIDR',
    ],
  },
  {
    ref: 'I.2(k)',
    title: 'Réduction de l’impact d’un incident (mécanismes de mitigation)',
    status: PARTIAL,
    controls: [
      'Confinement orchestré (SOAR isolate_host sous garde 4-eyes)',
      'Playbooks de réponse par type d’incident',
    ],
    note: 'Confinement et réponse orchestrés en place ; le durcissement anti-exploitation du produit hôte relève du déploiement.',
    path: 'Intégrer des mécanismes anti-exploitation au durcissement de l’hôte (ASLR/DEP, cloisonnement).',
  },
  {
    ref: 'I.2(l)',
    title: 'Journalisation et supervision de l’activité interne pertinente',
    status: COVERED,
    controls: [
      'SIEM (Wazuh 4.14) + moteur de détection ATT&CK — activité interne enregistrée et surveillée',
      'Journaux d’audit (accès, modifications) et corrélation XDR',
    ],
  },
  {
    ref: 'II.1',
    title: 'Identification/documentation des vulnérabilités et SBOM',
    status: PARTIAL,
    controls: [
      'Détecteur de vulnérabilités natif + Trivy (SBOM des cibles analysées)',
      'VEX — inventaire d’exploitabilité',
    ],
    note: 'Identification et SBOM assurés pour les cibles analysées ; la couverture SBOM exhaustive dépend du périmètre configuré.',
    path: 'Étendre la génération de SBOM à l’ensemble du périmètre déployé et l’automatiser en CI.',
  },
  {
    ref: 'II.2',
    title: 'Remédiation sans délai via des mises à jour de sécurité',
    status: COVERED,
    controls: [
      'Gestion des vulnérabilités (SLA de remédiation par bande P1–P4, registre d’acceptation, recalcul)',
      'Minuteur d’échéances réglementaires',
    ],
  },
  {
    ref: 'II.3',
    title: 'Tests et revues de sécurité réguliers',
    status: COVERED,
    controls: [
      'BAS / pentest intégré + boucle détection↔validation (Atomic Red Team)',
      'Audits de sécurité en CI (OWASP, revue de code, finecomb)',
    ],
  },
  {
    ref: 'II.5',
    title: 'Politique de divulgation coordonnée des vulnérabilités',
    status: OUT_OF_SCOPE,
    controls: [],
    note: 'Processus organisationnel (politique et point de contact de divulgation coordonnée) — hors périmètre de la plateforme technique.',
  },
];

/** Couverture des exigences essentielles CRA (Annexe I) par les contrôles du produit. */
export function craMeasuresCoverage(): FrameworkCoverage {
  return buildCoverage('CRA', 'Annexe I (exigences essentielles)', CRA_ANNEX1_URL, MEASURES);
}
