# Alignement sur le dossier technique « Plateforme SOC as a Service »

Ce document met en regard les **spécifications du dossier technique** (nom de
code « Vigie ») et l'**état réel de SENTINEL‑AGENTIC‑SOC** (v4.37.0+), et trace
la feuille de route des écarts.

## Cadrage

Le dossier décrit une plateforme **microservices d'entreprise** (NestJS, Next.js,
agent Go, vLLM, PostgreSQL+RLS, Temporal, NATS, Keycloak, OpenBao, Kubernetes,
facturation Stripe/CinetPay). SENTINEL‑AGENTIC‑SOC est à l'inverse un **artefact
unique** : un installeur Bash idempotent embarquant du Python **stdlib** + UI
HTML, mono‑VM, sans Docker, sur **Wazuh 4.14** — c'est‑à‑dire le « dernier
recours » que le dossier mentionne lui‑même (p. 32).

**Principe d'alignement :** on rapproche SENTINEL des spécifications **sans
dénaturer son architecture**. Les items qui exigent une pile différente
(Kubernetes, microservices, base relationnelle, agent Go, SSO Keycloak,
paiements) sont **différés** comme chantiers distincts, pas empilés dans
l'installeur. Chaque amélioration est livrée en **incréments vérifiés** (tests,
bash ‑n, shellcheck, audits), précisément pour rester chirurgical.

## Légende
✅ Aligné · 🟢 Amélioré (cette passe) · 🟡 Partiel · 🔴 Différé (raison) · ⛔ Hors‑architecture

## Matrice

| § | Module / spéc | État | Note |
|---|---|---|---|
| 7 | **Score de priorité composite** `P=100×(0,35E+0,25S+0,20C+0,20X)` | 🟢 | Implémenté et testé (`priority_score`, `SLA_DAYS`) ; C/X dépendent de l'inventaire d'actifs (différé) |
| 7 | Enrichissement KEV/EPSS/CVE/ATT&CK, cycle, VEX | ✅ | Déjà présent (Trivy, EPSS FIRST, Ansvar, VEX CycloneDX) |
| 7 | « correctif non confirmé » sans version sourcée | 🔴 | Dépend d'une **version corrigée sourcée** (provenance avis éditeur) que SENTINEL ne trace pas encore ; poser le marqueur sans cette donnée firerait sur tout (bruit). À brancher avec l'enrichissement d'avis éditeur (différé). |
| 9 | SOC : détection, triage, SOAR, playbooks, chasse, YARA, CTI | ✅ | Console complète + intel abuse.ch |
| 9 | Matrice d'autonomie (défauts par type d'action) | 🟡 | SOAR + approbation présents ; **défauts exacts du §9 à encoder** (prochaine passe) |
| 10 | Incidents : dossier, cycle, notification RGPD/NIS2/DORA | ✅ | `reg_timer` (CRA/NIS2/RGPD/DORA) + cases |
| 10 | Bandes SLA S1/S2/S3/S4 (15 min / 30 min / 4 h / 1 j) | 🟡 | **Défauts SLA à aligner** (prochaine passe) |
| 16 | Politique de divulgation + `security.txt` | 🟢 | `SECURITY.md` ajouté ; `security.txt` (RFC 9116) servi par nginx à `/.well-known/security.txt` |
| 16 | Posture plateforme (audits, CSP, CI) | ✅ | 5 passes d'audit indépendantes, aucun Critique/Élevé |
| 15 | API REST `/v1`, erreurs **RFC 9457**, Idempotency‑Key | 🟡 | OpenAPI documenté ; **format `problem+json` et Idempotency‑Key à implémenter** (prochaine passe) |
| 15 | 404‑not‑403 cross‑tenant | ✅ | Déjà le comportement (rapports, cases) |
| 5 | Isolation multi‑tenant | 🟡 | Pass‑through indexeur (DLS) + regex rapports ; audité. Modèle 5‑barrières/PostgreSQL‑RLS = architecture différente |
| 8 | BAS / validation d'exposition (Atomic Red Team) | 🟡 | Présent ; renommage N0‑N2 « validation automatisée de l'exposition » à aligner |
| 11 | Copilot IA (ollama/openai/anthropic, fallback) | 🟡 | Présent ; passerelle vLLM + harnais d'éval = chantier séparé |
| 12 | Rapports exec/tech | 🟡 | HTML+SVG présents ; Word/PDF (Gotenberg/docxtpl) + PAdES = module différé |
| 13 | RBAC + journal d'audit | 🟡 | Présent ; **SSO/SAML/OIDC/SCIM/MFA/passkeys = Keycloak, différé** |

## Chantiers différés (hors architecture mono‑VM — produit distinct « Vigie »)

Ces modules exigent une pile incompatible avec l'installeur Bash mono‑VM. Les
empiler ici dénaturerait le produit ; ils relèvent d'une V2 microservices.

| Module | Raison du report |
|---|---|
| 🔴 **Facturation & paiements** (§14) | Grand livre en partie double + connecteurs de paiement (Stripe/CinetPay) : service dédié, flux financiers. Non empilable dans un installeur ; les flux de collecte de paiement ne sont pas construits ici. |
| 🔴 **Identité Keycloak** (§13) | SSO SAML/OIDC, SCIM, MFA, passkeys, bris‑de‑glace : remplacerait l'auth pass‑through — réarchitecture majeure. |
| 🔴 **Agent compagnon Go + découverte réseau** (§6) | Nouveau binaire/langage, sondes réseau 3 passes, fusion d'identités. |
| 🔴 **Couche données PostgreSQL + RLS + Temporal + NATS/CloudEvents** (§15) | Remplace l'état fichier/indexeur + bus Scale. Pile relationnelle/événementielle complète. |
| 🔴 **Infra Kubernetes/Helm/ArgoCD/OpenTofu + OTel** (§17) | Contredit le mono‑VM « une commande, sans Docker ». |
| 🔴 **Rapports Word/PDF via Gotenberg + PAdES/Factur‑X** (§12) | Chaîne de rendu documentaire + signature. |
| 🔴 **Passerelle vLLM + harnais d'évaluation IA** (§11) | Service d'inférence + jeu d'éval 300 cas / 100 injections. |

## Prochaines passes chirurgicales (compatibles mono‑VM)

Dans l'ordre de ROI, chacune vérifiée et poussée séparément :

1. **Bandes SLA incidents** (§10) + **matrice d'autonomie SOAR** (§9) : encoder les défauts exacts du dossier comme configuration.
2. ~~**`security.txt`** servi par nginx (§16) pointant vers `SECURITY.md`.~~ ✅ **Fait** (v4.38.0).
3. **Erreurs API `application/problem+json` (RFC 9457)** + en‑tête **Idempotency‑Key** sur les mutations (§15).
4. **Fiche « correctif non confirmé »** propagée à la console (§7), et branchement de `priority_score` dès qu'un actif porte criticité/exposition.
5. **Renommage « validation automatisée de l'exposition » N0‑N2** dans le module pentest (§8).

Ces cinq items tiennent dans l'architecture actuelle ; les chantiers différés
ci‑dessus sont, eux, une décision **produit** (construire « Vigie » comme offre
séparée), pas une simple amélioration de SENTINEL.
