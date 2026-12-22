# @vigie/wazuh-migrate — audit & migration d'un Wazuh existant

Audite une installation Wazuh existante (gestionnaire + agents), puis **l'adopte**
dans Vigie : enrôle ses agents dans un tenant, crée les actifs, et génère le
gabarit de transfert des alertes vers l'ingestion Vigie.

> Cadre : Wazuh reste le **moteur de détection**. « Migrer » = auditer l'existant
> puis l'intégrer à la supervision multi-tenant de Vigie et faire suivre ses
> alertes. Le module est **lecture seule** côté Wazuh ; il ne modifie jamais
> l'installation auditée.

## Contenu

- `WazuhClient` — client API Wazuh en lecture (auth, `/manager/info`, `/agents`).
- `auditWazuh(info, agents, config)` — audit **pur** : état du gestionnaire
  (version supportée), inventaire des agents (actifs / déconnectés / jamais
  connectés / en retard) et constats de configuration (détecteur de
  vulnérabilités, FIM, TLS d'enrôlement, mot de passe d'enregistrement).
- `planMigration(agents, { tenant, ingestUrl })` — plan **pur** : entrées
  d'import (agent → actif), agents écartés (jamais connectés), et gabarit
  `ossec.conf` de transfert vers `…/v1/ingest/wazuh`.

## CLI

```bash
# Audit + plan (dry-run, aucune modification) :
node bin/cli.ts --wazuh-url https://wz:55000 --user admin --pass '•••' \
  --vigie-url https://vigie.example --tenant <uuid>

# Appliquer l'import dans Vigie (rôle admin requis) :
node bin/cli.ts … --vigie-token <jwt> --apply
```

Drapeaux de configuration (vrai par défaut) : `--no-vuln-detector`, `--no-fim`,
`--no-tls`, `--no-authd-password` pour signaler ce qui est désactivé.

## Vérifier

```bash
npm run verify   # tsc --noEmit + node --test
```

Exécuté directement en TypeScript (Node ≥ 22, strip-types) — pas de build.
L'application dans Vigie passe par `POST /v1/admin/agents/import` (résultat par
agent ; un agent détenu par un autre tenant échoue sans casser le lot).
