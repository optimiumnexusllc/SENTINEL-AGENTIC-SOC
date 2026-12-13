# SENTINEL-AGENTIC-SOC — Conformité & experts réglementaires

> **Principe d'honnêteté.** Les énoncés *opposables* (articles de loi, clauses ISO citées) ne doivent jamais venir de la mémoire d'un modèle. Les experts réglementaires de ce dépôt s'appuient sur le connecteur **Ansvar Gateway**, qui récupère le **texte officiel** et cite chaque affirmation. Ce document distingue ce qui est livré *sans* citation (auto-évaluation d'ingénierie) de ce qui exige le connecteur.

## Experts disponibles (nécessitent le connecteur Ansvar AI actif dans la conversation)

| Expert | Produit |
|---|---|
| `regulatory-threat-model` | STRIDE + obligations UE applicables (RGPD, NIS2, CRA, AI Act), **citées** |
| `iso-standards-expert` / `gap-analysis` | Gap ISO/IEC 27001 clause par clause, **cité** |
| `incident-reporting-navigator` | Qui notifier (NIS2/RGPD/DORA/CRA), autorité et délais, **cités** |
| `cra-vulnerability-obligations` | Obligations CRA de traitement/reporting des vulnérabilités |
| `vulnerability-decisions` | Décisions chiffrées contre seuils + VEX fusionné + plan coûté |

### État du connecteur (mis à jour)
Le connecteur **Ansvar AI** est désormais **actif dans la session**. Niveau actuel : **free tier**.
- ✅ **Disponibles et utilisés** : renseignement sur les vulnérabilités **cité** — `get_cve_details`, `get_epss_score`, `check_kev_status`, avis nationaux (CERT-FR), SSVC CISA. Déjà exploités pour enrichir le VEX (`docs/examples/vex-sample.json`) et la priorisation (`docs/VULN-PRIORITIZATION.md`) avec des données réelles citées (NVD, FIRST, CISA).
- 🔒 **Gated (tier supérieur)** : les **workflows** `regulatory-threat-model`, `gap-analysis` (ISO 27001), `tara`, etc. sont marqués `workflows: false` sur le free tier. La **recherche de texte légal** (`search`, `get_provision`, `discover_eu_legislation`) reste disponible pour citer un article précis à la demande (CRA, NIS2, RGPD, DORA).

Pour obtenir les **gap analyses citées complètes** (ISO clause par clause, threat model réglementaire opposable), passer à un tier Ansvar avec `workflows: true` (voir https://ansvar.eu/gateway). En attendant, je peux citer des **provisions précises** à la demande. Premières provisions citées livrées dans [`REGULATORY-OBLIGATIONS.md`](REGULATORY-OBLIGATIONS.md) (CRA art. 14, NIS2 art. 23).

## Livré sans connecteur (auto-évaluation d'ingénierie)

- **`docs/THREAT-MODEL.md`** — modèle de menace STRIDE complet de l'architecture, mitigations en place et risques résiduels. Honnête, non juridique.
- **`docs/VULN-PRIORITIZATION.md`** — méthode CVSS × EPSS × KEV × exposition + VEX (CycloneDX), fondée sur des données publiques déjà exploitées par la plateforme.

## ISO/IEC 27001:2022 — cartographie de capacités (NON opposable)

Mise en correspondance **de haut niveau** des capacités SENTINEL avec les **thèmes** de l'Annexe A 2022. Ceci **n'est pas** un gap analysis cité : il situe la couverture, il ne remplace pas l'évaluation clause par clause de `iso-standards-expert`.

| Thème Annexe A (2022) | Couverture SENTINEL (indicative) |
|---|---|
| **Organisationnel** (politiques, rôles, CTI, réponse) | SOAR, playbooks IR, Threat Intel, multi-tenant RBAC |
| **Personnes** (sensibilisation, accès) | comptes analystes, RBAC/DLS par tenant |
| **Physique** | hors périmètre (dépend de l'hébergeur de la VM) |
| **Technologique** (journalisation, surveillance, vulnérabilités, détection, sauvegarde, crypto) | SIEM/XDR, détection de vulnérabilités priorisée, EDR via agents, détection-as-code (Sigma/YARA), sauvegardes, TLS |

Contrôles particulièrement soutenus : **surveillance & journalisation**, **gestion des vulnérabilités techniques**, **gestion des incidents de sécurité**, **renseignement sur les menaces**. Zones dépendant du déploiement : **chiffrement au repos**, **gestion des clés**, **continuité**, **sécurité physique**.

> Pour une **analyse d'écart citée** (texte de clause ISO, niveau de maturité par contrôle, plan), activez le connecteur Ansvar et lancez `iso-standards-expert` / `gap-analysis`.

## Statut des 4 experts demandés

| Demandé | Statut |
|---|---|
| Revue de code sécurité | ✅ **Livré** — durcissements appliqués et poussés (bus tenant, garde-fou réseau CTI). |
| Threat model réglementaire | ◑ **Partiel** — STRIDE livré (`THREAT-MODEL.md`) ; portée réglementaire indicative ; citation en attente du connecteur. |
| Gap ISO 27001 | ◑ **Partiel** — cartographie de thèmes livrée (ci-dessus) ; gap cité en attente du connecteur. |
| Décisions de vulnérabilités | ✅ **Livré + cité** — méthode + générateur VEX CycloneDX + exemple sur **données réelles citées** (NVD/FIRST/CISA via Ansvar). Version chiffrée contre seuils déclarés = workflow tier supérieur. |
