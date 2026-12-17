# ADR 0001 — Pile, isolation multi‑tenant et réutilisation du métier

- Statut : accepté (phase 0)
- Date : 2026‑12‑17

## Contexte

Vigie vise un SOC‑as‑a‑Service enterprise multi‑clients. SENTINEL‑AGENTIC‑SOC
existe déjà (mono‑VM, Bash + Python stdlib, Wazuh 4.14) et a des **actifs
métier prouvés** (priorisation, VEX, notification réglementaire, playbooks,
CTI). Trois voies : (a) étendre SENTINEL, (b) réécrire tout de zéro,
(c) nouveau socle enterprise réutilisant le métier.

## Décision

**Voie (c).** Nouveau dépôt `vigie` avec un socle microservices sur Kubernetes,
**réutilisant** les librairies métier de SENTINEL via `packages/content/`.
SENTINEL reste le SKU Lite.

Choix structurants :

1. **Isolation par PostgreSQL RLS** (pas « confiance applicative seule »). Chaque
   table tenant porte `tenant_id` et une politique RLS. L'API pose
   `app.tenant` par transaction. → isolation **prouvable**, testable.
2. **Identité déléguée à Keycloak** (SSO/OIDC/SAML, MFA, SCIM) plutôt qu'une
   auth maison. L'auth pass‑through de SENTINEL ne passe pas à l'échelle
   enterprise.
3. **Wazuh derrière un adaptateur** (`packages/` port) : on garde le moteur de
   détection sans s'y coupler ; migration 4.14 → 5.x absorbée par l'adaptateur.
4. **Contracts‑first** : OpenAPI 3.1 + schéma SQL + modèle authz sont la source
   de vérité ; le code en découle. Les erreurs suivent **RFC 9457**.
5. **Durabilité** : Temporal (processus longs idempotents) + NATS (événements,
   outbox). Pas de « cron + état implicite ».
6. **IA en proposition** : vLLM derrière un schéma JSON ; décision = code.

## Conséquences

- (+) Isolation vérifiable, identité standard, exploitation à l'échelle, build
  reproductible (GitOps/IaC), réutilisation du métier déjà audité.
- (−) Complexité opérationnelle (K8s, Keycloak, Temporal) → exige des SRE et de
  l'astreinte ; coût d'infra supérieur au mono‑VM.
- Les actifs portés sont en Python ; l'API est en TS. Frontière de langage
  assumée : le métier Python est exposé soit comme service (`apps/ai` /
  worker), soit réécrit progressivement en `packages/` TS là où la latence
  l'exige. À trancher par item en phase 2 (ADR 0002).

## Alternatives écartées

- **(a) Étendre SENTINEL** : plafond d'architecture (mono‑VM, pas de RLS, pas de
  SSO/HA). Rejeté pour l'enterprise.
- **(b) Réécrire de zéro** : jette les actifs métier prouvés. Gaspillage et
  régression de couverture.
