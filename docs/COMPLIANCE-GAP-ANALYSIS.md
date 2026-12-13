# Gap-analysis conformité — SENTINEL-AGENTIC-SOC

Évaluation **contrôle par contrôle** de ce que la plateforme couvre, face aux
mesures de gestion du risque de cybersécurité. Citations réelles via le
connecteur Ansvar (EUR-Lex, Publications Office of the EU, licence
EUR-Lex-Decision-2011-833), vérifiées le 2026-12-13.

> **Cadrage honnête.** SENTINEL est un **outil technique de détection, réponse,
> gestion de vulnérabilités et reporting d'incidents**. Il *soutient* la
> conformité ; il ne la *constitue pas*. Beaucoup de mesures NIS2/DORA sont
> **organisationnelles** (gouvernance, continuité d'activité, formation, RH) et
> sortent par nature du périmètre d'un outil. Les « gaps » ci-dessous sur ces
> axes sont **attendus**, pas des défauts produit.

## Référentiel : NIS2 art. 21(2) — mesures de gestion du risque

Source citée : **NIS2, art_21** (Directive (EU) 2022/2555),
`https://eur-lex.europa.eu/eli/dir/2022/2555/oj#art_21`.

| Mesure NIS2 art. 21(2) | Couverture SENTINEL | Verdict | Fourni par |
|---|---|---|---|
| (a) politiques d'analyse de risque et de sécurité SI | scoring de risque des alertes/incidents ; priorisation CVE (EPSS/KEV) | **Partiel** | `risk_score`, enrichissement CVE ; *la politique* reste gouvernance |
| (b) traitement des incidents | SOAR, cases, playbooks IR, minuteur réglementaire, dossier de notification | **Couvert** | `sentinel_soar`, cases console, `sentinel_playbooks`, `sentinel_reg_timer` |
| (c) continuité d'activité (sauvegarde, PRA, gestion de crise) | playbooks de crise partiels ; **pas** de sauvegarde/PRA | **Gap / hors-périmètre** | playbooks IR (crise uniquement) |
| (d) sécurité de la chaîne d'approvisionnement | scan conteneurs Trivy, VEX, SBOM, enrichissement CVE | **Partiel** | `sentinel_trivy_scan`, `sentinel_vex` ; *la relation fournisseur* reste gouvernance |
| (e) sécurité acquisition/dev/maintenance **incl. traitement & divulgation des vulnérabilités** | gestion de vulnérabilités de bout en bout, divulgation coordonnée (CRA art. 13), VEX machine-readable | **Couvert** (volet vuln) | pipeline vuln, VEX, réf. CRA art. 13 ; *le SDLC* reste hors-périmètre |
| (f) procédures d'évaluation de l'efficacité des mesures | métriques MTTR, conformité SLA, tableaux de couverture | **Partiel** | dashboards console (mesure, pas politique) |
| (g) cyber-hygiène de base et formation | exercices purple-team possibles (Atomic Red Team) | **Gap / hors-périmètre** | `sentinel_atomic` (marginal) ; pas une plateforme de formation |
| (h) cryptographie et chiffrement | TLS 1.2/1.3 durci à la terminaison nginx | **Partiel** | config nginx ; *la politique crypto org.* reste gouvernance |
| (i) sécurité RH, contrôle d'accès, gestion des actifs | RBAC + isolation tenant (pass-through), inventaire d'agents/actifs (Wazuh) | **Partiel** | console RBAC, inventaire Wazuh ; *la sécurité RH* est hors-périmètre |
| (j) MFA / auth continue, communications sécurisées | auth déléguée à l'indexeur (MFA possible côté indexeur) ; console sans MFA propre | **Partiel / Gap** | pass-through auth ; MFA à activer côté indexeur |

**Score de couverture technique (NIS2 art. 21(2)) :** 2 Couvert · 5 Partiel ·
3 Gap/hors-périmètre. SENTINEL adresse fortement les axes **détection,
traitement d'incident et de vulnérabilités** ; les axes gouvernance/continuité/
formation/RH relèvent du programme de conformité de l'organisation.

## Autres cadres

- **CRA (Règlement (EU) 2024/2847)** — **reporting** art. 14 (24 h/72 h/14 j) et
  **traitement des vulnérabilités** art. 13 + Annexe I Partie II : **couverts** côté
  outil (minuteur, VEX/SBOM, divulgation coordonnée). Exigences produit de
  l'Annexe I Partie I (conception sécurisée du *produit surveillé*) : hors-périmètre.
- **DORA (Règlement (EU) 2022/2554)** — **reporting** d'incident TIC majeur art. 19 :
  **couvert** (minuteur, 3 temps). Gestion du risque TIC art. 5-16, tests de
  résilience, gestion du risque tiers : **partiel/gouvernance**.
- **RGPD (Règlement (EU) 2016/679)** — notification art. 33/34 : **couverte** côté
  outil (minuteur, dossier, déclencheurs de risque). Le reste du RGPD (bases
  légales, droits des personnes) est hors-périmètre d'un SOC.

Détail des citations de reporting : `docs/REGULATORY-OBLIGATIONS.md`.

## Écarts recommandés à adresser (côté outil)

1. **(j) MFA console** — documenter/encourager l'activation MFA à l'indexeur ;
   envisager un second facteur au niveau console. *(amélioration produit)*
2. **(f) preuve d'efficacité** — exporter les métriques MTTR/SLA en rapport
   d'efficacité périodique (lien avec les rapports exec/tech existants).
3. **(d) chaîne d'appro.** — enrichir le VEX d'un volet « évaluation fournisseur »
   référençant NIS2 art. 21(3) et art. 22(1).

## Limites

Analyse documentaire ciblée, non un audit de conformité certifié. La
détermination du rôle réglementaire (entité essentielle/importante, fabricant
CRA, entité financière DORA) et l'évaluation des contrôles organisationnels
requièrent une analyse dédiée par un professionnel.
