# SENTINEL-AGENTIC-SOC — Modèle de menace (STRIDE)

> Modèle de menace au niveau architecture, méthode STRIDE. Il énumère les menaces par composant et frontière de confiance, les mitigations **déjà en place** et les **risques résiduels** à traiter. La *portée réglementaire* en fin de document est **indicative** : la détermination opposable (articles exacts CRA/NIS2/DORA/RGPD, obligations ISO citées) nécessite le connecteur Ansvar Gateway (voir dernière section).

## Composants & frontières de confiance

| # | Composant | Exécuté comme | Frontière de confiance |
|---|---|---|---|
| C1 | Agents (Windows/Linux/conteneurs) | service agent | Agent ↔ Manager (clés authd) |
| C2 | `wazuh-manager` / `analysisd` | root (Wazuh) | ingestion, corrélation |
| C3 | Indexeur OpenSearch | service | Console ↔ Indexeur (creds analyste + clause tenant forcée) |
| C4 | Dashboard | service | Analyste ↔ Dashboard (TLS) |
| C5 | nginx (reverse proxy `/console` `/copilot` `/`) | www | terminaison TLS, exposition |
| C6 | Console (`ThreadingHTTPServer`) | `sentinel-ai` | Analyste ↔ Console (auth, session, CSRF, DLS) |
| C7 | Copilot | `sentinel-ai` | NL → requête SIEM (clause tenant forcée) |
| C8 | Moteur IA (Ollama local / API) | `sentinel-ai` | Alerte (donnée non fiable) → LLM |
| C9 | Service de rapports | `sentinel-ai` | compte DLS par tenant |
| C10 | Broker SOAR | root (allowlist) | actions privilégiées (off par défaut) |
| C11 | Triggers path-unit | root (étroit) | console dépose `.req` → oneshot root |
| C12 | Bus Scale / Fetcher CTI | `sentinel-ai` | bus local ; CTI ↔ Internet (abuse.ch) |

## Analyse STRIDE

### Spoofing (usurpation)
- **Menaces** : faux agent s'enrôlant ; usurpation d'analyste ; usurpation de compte API Wazuh.
- **En place** : enrôlement par clé (`authd.pass`) ; sessions + anti-brute-force (rate-limit console) ; mots de passe API gérés, `wazuh-wui` changé avant `wazuh` ; TLS partout.
- **Résiduel** : PKI interne auto-signée (ajouter une CA d'entreprise en option) ; envisager mTLS analyste pour les déploiements sensibles.

### Tampering (altération)
- **Menaces** : modification de `ossec.conf` cassant le manager ; injection de règles malveillantes ; corruption du mapping d'index ; fichiers tiers non fiables.
- **En place** : jamais d'édition manuelle d'`ossec.conf` (bloc active-response séparé), `wazuh-analysisd -t` avant restart, sauvegarde pristine ; déploiement de règles via API Wazuh ; `fix-index-mapping` ; fichiers téléchargés traités comme non fiables (`-I`, `--form-string`) ; **validation des noms de topic du bus** (pas de `..`/`/`), assainissement du segment tenant.
- **Résiduel** : intégrité des règles tierces (rule-sync) — ajouter une vérification de signature/hash et un filtrage par licence (déjà amorcé dans `rule-sources.json`).

### Repudiation (répudiation)
- **En place** : journal d'audit de la console (`audit()`), double validation SOAR (4-eyes) avec SLA, traçabilité des actions privilégiées.
- **Résiduel** : exporter l'audit vers un stockage append-only/immuable (le bus Scale peut servir de journal durable).

### Information disclosure (divulgation) — **critique en contexte HDS**
- **Menaces** : fuite inter-tenant ; exposition de secrets ; accès non autorisé aux rapports.
- **En place** : **isolation tenant** (DLS indexeur + clause tenant forcée côté serveur, **vérifiée automatiquement** par `tests/test_copilot_pipeline.py` — aucune fuite) ; secrets hors dépôt (`.gitignore`) ; contrôle d'accès des rapports par regex de tenant ; TLS.
- **Résiduel** : chiffrement au repos des index (OpenSearch) ; cloisonnement renforcé si co-tenance de données de santé très sensibles.

### Denial of service
- **En place** : rate-limit console ; blocage IP de l'API Wazuh ; rétention/compaction du bus ; **garde-fou mémoire** sur les réponses réseau CTI.
- **Résiduel** : quotas par tenant sur les requêtes copilot/console ; limites sur la taille des agrégations SIEM.

### Elevation of privilege
- **En place** : **actions privilégiées off par défaut** (`CONSOLE_PRIVILEGED_ACTIONS=false`) ; triggers via path-units root **étroites** (la console non-root ne peut que déposer un `.req`) ; services en `sentinel-ai` ; broker avec allowlist root ; units systemd durcies (`NoNewPrivileges`, `ProtectSystem=strict`, logs Wazuh en lecture seule).
- **Résiduel** : revue périodique de l'allowlist du broker ; confinement supplémentaire (seccomp) pour les oneshots root.

## Risque transverse : injection de prompt LLM
Le contenu des alertes (champs d'attaquant : `rule.description`, `full_log`, noms) alimente le copilot et les synthèses de rapport. Un attaquant pourrait tenter d'injecter des instructions dans ces champs.
- **En place** : les données SIEM sont étiquetées *non fiables* dans les prompts ; le plan de requête est contraint par un schéma et la clause tenant est **réappliquée côté serveur** (jamais issue du LLM) ; repli déterministe si le LLM dérape.
- **Résiduel** : neutraliser/encadrer les champs libres avant de les passer au LLM ; limiter la longueur ; surveiller les sorties du LLM qui tenteraient d'élargir la portée.

## Risques résiduels prioritaires (synthèse)
1. **Intégrité de la chaîne d'approvisionnement des détections** (règles tierces) → signature/hash + filtrage licence.
2. **Injection de prompt** via contenu d'alerte → neutralisation des champs libres.
3. **Chiffrement au repos** des index pour données de santé.
4. **PKI d'entreprise** en remplacement de l'auto-signé.
5. **Audit immuable** (exporter vers le bus/stockage WORM).
6. **Rayon d'impact mono-VM** → l'édition Scale permet de segmenter.

## Portée réglementaire — *indicative, à confirmer via connecteur*
En tant qu'hébergeur traitant des **données de santé (HDS)** et éditant un **produit avec éléments numériques**, plusieurs régimes UE peuvent s'appliquer : **RGPD** (données personnelles de santé), **CRA** (obligations de traitement des vulnérabilités et de reporting pour un produit de sécurité), **NIS2** (si l'entité ou ses clients sont des entités essentielles/importantes), **DORA** (clients du secteur financier).

> ⚠️ Ces lignes sont **indicatives** et ne constituent pas un avis juridique. La détermination **opposable** — quels articles s'appliquent, à quel rôle, avec quels délais — se fait avec l'expert `regulatory-threat-model` / `incident-reporting-navigator`, qui **cite le texte officiel** via le connecteur Ansvar Gateway. Activez les outils du connecteur **Ansvar AI** dans la conversation pour obtenir cette version citée (voir `docs/COMPLIANCE.md`).
