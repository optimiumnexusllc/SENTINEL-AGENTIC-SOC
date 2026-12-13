# API console — OpenAPI & tests de sécurité 42Crunch

`openapi.yaml` décrit la surface principale de l'API console (modèle d'auth
cookie `sentinel_console` + jeton CSRF `X-SENTINEL-CSRF`, isolation tenant
pass-through). C'est une **spec représentative** à étendre endpoint par endpoint
(voir la table de routage dans `sentinel_console.py`) pour une couverture
exhaustive.

## Audit statique 42Crunch (hors ligne)

```bash
# Prérequis : binaire 42c-ast + clé API 42Crunch (compte opérateur)
42c-ast audit docs/api/openapi.yaml
```

L'audit statique note la spec (sécurité des schémas, données, auth) sans
endpoint vivant.

## Scan dynamique 42Crunch (conformité + BOLA/BFLA)

Le scan de conformité et les tests d'autorisation (BOLA/BFLA) **nécessitent** :
- un endpoint **vivant** (console démarrée derrière nginx),
- des **identifiants** valides pour obtenir cookie + CSRF,
- le binaire + la clé API 42Crunch.

Ces éléments relèvent de l'**opérateur** (non fournis dans ce dépôt). Le scan
vérifierait notamment l'isolation objet (BOLA) sur `/api/cases`, `/api/regtimer`
et `/reports/{file}` — déjà conçue côté backend (auth pass-through + préfixe
tenant vérifié, cf. `docs/OWASP-AUDIT-2025.md`).

## État

| Phase | Faisable ici | Note |
|---|---|---|
| Génération OpenAPI | ✅ | `openapi.yaml` (surface principale) |
| Audit statique | ⚠️ opérateur | nécessite binaire + clé 42Crunch |
| Scan live BOLA/BFLA | ⚠️ opérateur | nécessite endpoint vivant + identifiants |
