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
