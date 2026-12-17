# Vigie — Architecture cible

Architecture **multi‑tenant, en zones**, sur Kubernetes, selon le dossier
technique. Objectif : isolation prouvable, HA, observabilité, et une frontière
nette entre « l'IA propose » et « le code vérifie ».

## Zones

```
                    Internet
                       │  (WAF + TLS 1.3)
        ┌──────────────┴───────────────┐
        │  ZONE EXPOSÉE                 │
        │  - Ingress / API Gateway      │
        │  - Portail web (Next.js)      │
        │  - agent-gateway (mTLS)       │
        └──────────────┬───────────────┘
                       │  (mTLS, politiques réseau)
        ┌──────────────┴───────────────┐
        │  ZONE APPLICATIVE             │
        │  - API (NestJS)  - worker (Temporal)
        │  - IA (vLLM)     - NATS (événements)
        │  - Keycloak (IdP)  - OpenBao (secrets/PKI)
        └──────────────┬───────────────┘
                       │  (réseau privé, RLS)
        ┌──────────────┴───────────────┐
        │  ZONE DONNÉES                 │
        │  - PostgreSQL 17 (RLS + pgvector)
        │  - Wazuh / OpenSearch (cellules par tenant)
        │  - Objet (rapports, preuves)  - sauvegardes WAL
        └───────────────────────────────┘
```

## Composants et responsabilités

| Composant | Rôle | Techno |
|---|---|---|
| Portail | UI multi‑tenant, self‑service | Next.js |
| API | REST `/v1`, autorité métier, authz | NestJS/TS |
| worker | Processus longs, idempotents (enrôlement, rapports, remédiation) | Temporal |
| IA | Résumés, hypothèses, requêtes — **sans décision finale** | vLLM + schéma JSON |
| agent‑gateway | Terminaison mTLS des agents, anti‑rejeu | Go |
| agent | Collecte + découverte réseau (phase 3) | Go |
| IdP | SSO SAML/OIDC, MFA, SCIM | Keycloak |
| Secrets/PKI | Coffre, certificats mTLS, rotation | OpenBao |
| Détection | Moteur SIEM/XDR derrière un **adaptateur** | Wazuh (+ port) |
| Données | État transactionnel, isolation **RLS** | PostgreSQL 17 |
| Événements | Bus, découplage, outbox | NATS JetStream |
| Observabilité | Traces/métriques/logs | OpenTelemetry → Prometheus/Grafana/Loki/Tempo |

## Isolation multi‑tenant (5 barrières)

1. **Jeton** : chaque requête porte un `tenant_id` dérivé de l'identité (jamais du corps).
2. **Autorisation** : l'API refuse toute ressource hors du `tenant_id` de la session (**404**, pas 403).
3. **Base** : PostgreSQL **RLS** — chaque table tenant a une politique `tenant_id = current_setting('app.tenant')`.
4. **Détection** : cellule Wazuh dédiée (ou DLS strict) par tenant.
5. **Réseau/secrets** : NetworkPolicies + secrets scoping par namespace/tenant.

## Principe IA

L'IA **propose** (résumé, hypothèse, requête, brouillon de fiche) dans un
**schéma JSON validé** ; le **code vérifie** avant tout effet (CVE/MITRE
résolus contre un référentiel local, action SOAR soumise à la matrice
d'autonomie). Un harnais d'évaluation (jeu annoté + tests d'injection) garde
l'autonomie sûre. Les entrées non fiables arrivent dans un champ **déclaré non
fiable**, jamais concaténées au prompt système.

## Flux de référence (constat de vulnérabilité)

```
Wazuh → adaptateur → API (normalise, tenant_id) → PostgreSQL (RLS)
      → enrichissement (KEV/EPSS/CVE) → priority_score (§7) → bande P1..P4
      → worker (fiche remédiation, VEX) → notification si seuil → audit
```

Flux détaillés et diagrammes de séquence : à compléter phase 1 (contracts‑first).
