# Vigie — stack locale (docker-compose)

Toute la plateforme sur un poste, pour le développement et la démo :
PostgreSQL (schéma + RLS + seed), Keycloak (realm `vigie` importé), `regtimer`,
l'API et le portail.

```bash
cd vigie/deploy/compose
docker compose up --build
```

- Portail : http://localhost:3000
- API : http://localhost:8080  (healthz: `/healthz`)
- Keycloak : http://localhost:8081  (admin/admin)

La base est initialisée dans l'ordre : rôle `vigie_app` → schéma (RLS) → seed
(tenant `demo` avec profil déclaré, un actif, l'agent `demo-agent`). L'API se
connecte en **vigie_app** (non superutilisateur : la RLS reste active).

> `AUTH_SECRET` et les mots de passe ici sont **dev-only** ; en production, tout
> vient d'OpenBao et les images sont signées (admission Sigstore). Cette stack
> n'est pas destinée à la production.

## Démo rapide

```bash
# Jeton d'un utilisateur du realm (grant direct), puis ingestion d'une alerte :
# voir infra/keycloak/README.md pour créer un utilisateur demo avec l'attribut tenant.
curl -s localhost:8080/healthz
```

## Validation (sans Docker)

```bash
python3 -I deploy/compose/validate_compose.py
```

L'E2E automatisé de référence (API + PostgreSQL + regtimer réels) est le test
`apps/api/test/journey.e2e-spec.ts`, exécuté en CI.
