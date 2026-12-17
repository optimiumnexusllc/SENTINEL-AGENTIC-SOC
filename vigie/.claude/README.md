# Kit d'automatisation Vigie (.claude/)

Garde-fous et automatisation de la **fabrique** (le build lui-même), pour que
la construction assistée par IA reste sûre et reproductible.

## Hooks (actifs, cf. settings.json)

| Hook | Déclencheur | Rôle |
|---|---|---|
| `guard-bash.mjs` | PreToolUse(Bash) | Refuse commandes destructrices / exfiltrantes / secrets |
| `guard-write.mjs` | PreToolUse(Write/Edit) | Bloque les secrets en clair ; signale les contrats |
| `verify-stop.mjs` | Stop | Applique la « définition de terminé » (tests, contrats) |

## Sous-agents à ajouter (phase 1, un fichier par agent sous `agents/`)

Spécialistes dispatchés par le build (le dossier en liste ~13). Prioritaires :
`db-rls-verifier` (prouve l'isolation), `api-contract-guard` (code↔OpenAPI),
`authz-matrix-tester` (role×route×tenant), `migration-writer`,
`observability-wirer`, `threat-modeler`.

## Skills à ajouter (sous `skills/`)

Procédures répétables maison : `add-tenant-table` (table + RLS + test),
`add-endpoint` (contrat→handler→test), `wire-temporal-workflow`,
`port-content-lib` (portage d'un actif SENTINEL), `compliance-evidence`
(preuve NIS2/DORA/CRA/RGPD via `packages/content/reg_timer.py`).

> Beaucoup de ces rôles sont déjà couverts par les plugins/skills installés
> (claude-security, finecomb, owasp, ansvar-compliance, kubernetes-mastery,
> api-drift-detector, 42crunch). On ne réécrit un agent/skill maison que pour
> ce qui est **spécifique à Vigie** (RLS, matrice authz, portage).
