# Architecture — SENTINEL-AGENTIC-SOC

## Vue d'ensemble

Tout tourne sur **une VM** (pas de Docker). Les services internes écoutent sur
`127.0.0.1` ; seul le reverse-proxy expose la console et le dashboard en 443.

```
Agents (parc, multi-OS)
   │  1514/1515 (TLS)
   ▼
┌───────────────────────── VM SENTINEL ─────────────────────────┐
│  wazuh-manager ─► wazuh-analysisd ─► décodeurs + règles        │
│        │                 │                                     │
│        │                 ├─► indexeur OpenSearch (9200, local) │
│        │                 │        ▲                            │
│        │                 │        │ filebeat                   │
│        │                 ▼        │                            │
│        │           spool IA  ─► moteur IA (triage, Ollama)     │
│        │                          │                            │
│        │                          ▼ événements enrichis        │
│        │                    règles 100900+ (verdicts IA)       │
│        ▼                                                        │
│  wazuh-apid (55000, local)                                     │
│                                                                │
│  Console unifiée (ThreadingHTTPServer, local)                  │
│    ├─ SOAR agentic (réponse orchestrée)                        │
│    ├─ modules SOC (incidents, intel, playbooks, hunting)       │
│    ├─ copilot (NL → requête indexeur)                          │
│    ├─ vulnérabilités (natif + Trivy + EPSS/KEV)                │
│    ├─ pentest/BAS, conformité, tenants, rapports IA            │
│    └─ déclencheurs sûrs (scan, rapport, rule-sync) via path-units │
│                                                                │
│  Dashboards OpenSearch rebrandés                               │
│                                                                │
│  nginx (reverse-proxy, 443) ─► console (/console) + dashboard  │
└────────────────────────────────────────────────────────────────┘
```

## Composants

- **Wazuh 4.14** : manager (collecte, décodage, corrélation, active-response),
  indexeur OpenSearch (stockage/recherche), dashboards (visualisation).
- **Moteur IA** (`sentinel-ai-engine`, utilisateur `sentinel-ai`) : consomme le
  spool d'alertes, appelle le LLM (Ollama local par défaut), réinjecte un verdict
  (règles 100900–100905).
- **Console unifiée** (`sentinel-console`, utilisateur `sentinel-ai`) : API +
  SPA ; CSRF, sessions, rate-limit ; interroge l'indexeur avec les droits de
  l'analyste connecté (+ clause tenant forcée côté serveur).
- **SOAR** (`sentinel-soar`) : file d'approbation, 4-eyes, SLA, actions
  allowlistées (block_ip, isolate, disable-user) via l'active-response Wazuh.
- **Trivy** (`sentinel-trivy-scan.timer`) : scan quotidien sandboxé, auto-découverte
  des cibles (conteneurs + chemins applicatifs).

## Multi-tenant (RBAC/DLS)

- Index **partagés** (pas un index par tenant) + **Document-Level Security**.
- Un tenant `<id>` = un rôle indexeur `sentinel_tenant_<id>` (DLS sur
  `data.sentinel_tenant == <id>`) + un groupe d'agents `tenant_<id>` + un compte
  de rapport DLS.
- Le pipeline IA tague chaque alerte avec le tenant déduit du groupe de l'agent
  (`map.tsv`, source de vérité réconciliée depuis l'indexeur).
- Isolation **logique** : un analyste ne voit que les données de son/ses tenants.

## Sécurité & privilèges

- Actions privilégiées OS (pare-feu, verrouillage) derrière un **broker root à
  liste blanche**, désactivé par défaut (`CONSOLE_PRIVILEGED_ACTIONS=false`).
- Opérations sûres en lecture seule (scan, rapport, rule-sync) exposées via des
  **path-units systemd dédiés** : la console dépose une requête, un service root
  étroit la consomme — pas de shell, pas de privilège large.
- Services durcis (systemd : `ProtectSystem=strict`, `NoNewPrivileges`,
  `ReadWritePaths` minimaux, plafonds mémoire).

## Empaquetage

Toute la plateforme est **un seul script Bash** qui embarque, via heredocs :
- les modules Python (stdlib uniquement) : moteur IA, console, SOAR, pentest,
  modules SOC, copilot, rapports, synchro de règles ;
- la console web (HTML/CSS/JS, page unique) ;
- le kit d'agents (tarball base64) : installeurs rebrandés deb/rpm/win/mac/unix.

Aucune dépendance exotique : portable, auditable, air-gap-friendly.

## Vigie — plateforme SOC-as-a-Service (multi-tenant)

En complément du produit installable sur une VM, le dépôt embarque **Vigie**
(`vigie/`), une plateforme SaaS multi-tenant : API **NestJS** (`apps/api`),
portail **Next.js** (`apps/portal`), **PostgreSQL 17** avec **RLS forcée**
(`packages/db`), contrats **OpenAPI** (`packages/contracts`). Principes :

- **Contracts-first** : l'OpenAPI, le schéma SQL + RLS et le modèle d'autorisation
  sont la vérité ; le code en découle dans le même changement.
- **Isolation tenant non négociable** : `tenant_id` vient de l'identité, jamais du
  corps ; toute table tenant a sa politique RLS (19 contrôles vérifiés) ; hors
  tenant → 404.
- **L'IA propose, le code vérifie** : aucune action à effet (isolation, escalade,
  notification) sans contrôle déterministe en amont.
- **Pas d'échec silencieux / honnêteté** : un 200 ne ment jamais sur un échec ;
  une mesure absente est `null`, pas `0` ; une tuile disparaît plutôt que d'afficher
  une valeur factice.

### Ponts SSOT (source unique, gardés en CI)

La capacité de détection est calculée **une fois**, dans le pack de contenu
SENTINEL (Python), puis **exportée** en JSON consommé par le portail Vigie. Une
garde CI régénère et compare (`git diff --exit-code`) : le JSON ne peut pas
diverger du catalogue.

| Export | Source | Consommé par |
| --- | --- | --- |
| `attack-map.json` | `content/export_attack_map.py` | carte ATT&CK du portail |
| `attack-capability.json` | `content/export_attack_coverage.py` | maturité de détection |
| `datasource-coverage.json` | `content/export_datasources.py` | sources de collecte |
| `correlation-chains.json` | `scale/export_correlation_chains.py` | chaînes de corrélation |
| `compliance-measures.json` | `apps/api/test/compliance-measures-export.spec.ts` | mémo ANSSI |

### Trois boucles déterministes — du signal à la note

Chaque boucle a **une seule source** et traverse les mêmes étages (tuile analyste
→ rapport direction → réponse SOAR → note de sécurité), sans double vérité.

```mermaid
flowchart LR
  subgraph SENTINEL["SENTINEL (Python)"]
    CAT["Catalogue de detection<br/>content/ + scale/"]
    CP["chain_persistence<br/>(duree)"]
    KC["kill_chain_progression<br/>(largeur)"]
    CAT --> CP
    CAT --> KC
  end

  subgraph SSOT["Ponts SSOT (garde CI)"]
    EXP["attack-map / attack-capability<br/>datasource-coverage / correlation-chains<br/>compliance-measures"]
  end
  CAT -->|export + git diff --exit-code| EXP

  subgraph VIGIE["Vigie (TS, RLS forcee)"]
    AP["attack-persistence"]
    AB["attack-breadth"]
    GOV["moteur SOAR<br/>needs_approval"]
    TILE["Tuiles analyste"]
    REP["Rapport direction"]
    SOAR["Playbooks SOAR"]
    SCORE["Note de securite"]
    AUDIT["audit_log<br/>append-only"]
  end

  CP --> AP
  KC --> AB
  EXP --> TILE

  AP --> TILE --> REP --> SOAR --> SCORE
  AB --> TILE
  GOV --> TILE
  SOAR --> AUDIT
  SCORE -.penalite -6/chaine, -5/entite, -4/action.-> REP
```

*Persistance* → `pb-persistent-campaign`, −6/chaîne. *Largeur* →
`pb-multi-stage-campaign`, −5/entité. *Gouvernance 4-eyes* → file actionnable,
SLA, −4/action hors délai, puis audit.

1. **Persistance (durée)** — `chain_persistence` (Scale) / `attack-persistence`
   (API) repèrent une chaîne d'attaque encore active dans la durée (≥ 2 signaux,
   écart ≥ 24 h, dernière < 7 j). → tuile « campagnes actives » → ligne « Menace »
   du rapport → playbook `pb-persistent-campaign` → pénalité −6/chaîne.
2. **Largeur (multi-techniques)** — `kill_chain_progression` (Scale) /
   `attack-breadth` (API) comptent les techniques ATT&CK distinctes visant une même
   entité (≥ 3 ⇒ multi-étapes). → tuile « campagnes multi-techniques » → ligne
   « Menace (largeur) » → playbook `pb-multi-stage-campaign` → pénalité −5/entité.
3. **Gouvernance (4-eyes)** — le moteur SOAR classe une action à effet
   `needs_approval` ; elle rejoint une **file transverse actionnable** (rôle
   `responder`, décision idempotente par état). → SLA + ligne « Gouvernance » du
   rapport → pénalité −4/action hors délai → `audit_log` (append-only, lisible).

### Conformité & échéances

La matrice de couverture relie les **mêmes contrôles** à **NIS2** (art. 21),
**DORA** (chap. II) et **CRA** (annexe I), avec un statut honnête (couvert /
partiel / hors périmètre) et une feuille de route (`path`). Le relevé est **scellé**
(SHA-256 canonique + HMAC-SHA256 + horodatage RFC 3161) : un auditeur vérifie
hors-ligne, à une date certaine, et toute altération casse le sceau. Les
**échéances de notification** (NIS2 art. 23, CRA art. 14, DORA art. 19, RGPD
art. 33) sont calculées depuis l'instant de connaissance et résumées (prochaine
échéance actionnable + arriéré), des deux côtés (console SENTINEL + portail Vigie).

> Vue d'ensemble illustrée : `vigie/docs/screenshots/deterministic_architecture.png`.
