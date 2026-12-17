# Vigie — conventions de construction (garde-fous)

Ce fichier cadre toute contribution, humaine ou IA. Les hooks `.claude/hooks/`
en appliquent une partie automatiquement.

## Règles d'or

1. **Contracts-first.** La vérité est dans `packages/contracts/` (OpenAPI),
   `packages/db/` (schéma + RLS) et `packages/authz/` (modèle). Le code en
   découle ; ne jamais faire diverger le code du contrat sans mettre à jour le
   contrat **dans le même changement**.
2. **Isolation tenant non négociable.** `tenant_id` vient de l'identité, jamais
   du corps. Toute table tenant a sa politique RLS. Hors tenant → 404.
3. **Pas de code factice en chemin de production.** Un bouton, une route, une
   fonction livrée **fait** ce qu'elle affiche, ou n'est pas livrée. Les
   emplacements vides (`apps/*` non encore en phase) sont marqués comme tels,
   pas présentés comme fonctionnels (audit dishonest-code).
4. **Pas d'échec silencieux.** Toute erreur se journalise ; aucun 200 qui ment
   sur un échec backend ; aucun `catch {}` muet.
5. **L'IA propose, le code vérifie.** Aucune décision à effet (action SOAR,
   notification, changement d'état) sans contrôle déterministe en amont.
6. **Secrets en coffre** (OpenBao). Jamais de secret en clair dans le dépôt, les
   logs, ou un artefact publié.

## Définition de « terminé »

Un changement n'est terminé que si : le contrat est à jour, les tests passent,
le lint/typecheck passe, et — pour une table tenant — le test d'isolation RLS
passe. `verify-stop` le vérifie avant de clore.

## Qualité imposée

- Erreurs API : **RFC 9457** (`application/problem+json`).
- Mutations : **idempotentes** (`Idempotency-Key`).
- Observabilité : tout service émet traces/métriques/logs OTel.
- Accessibilité : le portail vise **WCAG 2.1 AA**.

## Experts/skills à mobiliser (selon la tâche)

- Architecture/ADR → `engineering:architecture`, `engineering:system-design`
- Sécurité → `owasp-security-audit`, `finecomb`, `dishonest-code-audit`, `claude-security`
- Conformité → `ansvar-compliance-skills:*` (NIS2/DORA/CRA/RGPD, citations)
- Infra → `kubernetes-mastery:*`
- API → `api-drift-detector`, `42crunch-api-security-testing`
- Front → `frontend-design`, `a11y-enforcer`

## Marque / identité

Tout commit est poussé en tant que **OPTIMIUM NEXUS LLC**
(`dev@optimiumnexus.com` / `contact@optimiumnexus.com`), jamais sous une autre
identité.
