# Keycloak — identité de Vigie (SSO OIDC + MFA)

Keycloak est l'IdP : SSO OpenID Connect, **MFA TOTP**, rôles, et le claim
`tenant` que l'API exige. L'API ne vérifie jamais un mot de passe ; elle valide
la **signature RS256** du jeton d'accès contre le **JWKS** de Keycloak, plus
l'`issuer` et l'`audience`.

## Démarrer (dev)

```bash
cd vigie/infra/keycloak
KC_ADMIN_PASSWORD=... KC_DB_PASSWORD=... docker compose up -d
# Realm 'vigie' importé automatiquement (realm-vigie.json).
```

Console : http://localhost:8080 (admin / mot de passe fourni).

## Ce que le realm fournit

- **Rôles** : viewer, analyst, responder, admin (cf. `packages/authz/MODEL.md`).
- **MFA** : action requise `CONFIGURE_TOTP` par défaut → chaque utilisateur
  configure un authenticator à la première connexion. En production, préférer
  le flux *browser* avec OTP conditionnel.
- **Claim `tenant`** : mappé depuis l'attribut utilisateur `tenant`. **Chaque
  utilisateur doit porter l'attribut `tenant`** = l'UUID de son tenant (table
  `tenant`). C'est la source de l'isolation.
- **Audience** `vigie-api` ajoutée aux jetons d'accès.

## Brancher l'API

L'API lit (cf. `apps/api/src/auth/oidc.ts`) :

| Variable | Valeur (dev) |
|---|---|
| `OIDC_ISSUER` | `http://localhost:8080/realms/vigie` |
| `OIDC_AUDIENCE` | `vigie-api` |
| `OIDC_JWKS_URI` | *(déduit)* `${OIDC_ISSUER}/protocol/openid-connect/certs` |
| `OIDC_TENANT_CLAIM` | `tenant` |

La garde `AuthGuard` récupère la clé publique via le JWKS, vérifie
signature + issuer + audience + expiration, puis extrait `sub`, `tenant` et
`roles`. Le test `apps/api/test/auth.e2e-spec.ts` prouve ce chemin (RS256/JWKS)
avec un JWKS local, donc **sans dépendre d'un Keycloak vivant**.

## Créer un utilisateur de test

Dans la console → Users → Add user → onglet Attributes → `tenant` = `<uuid du
tenant>` → Role mapping → `analyst`/`admin` → Credentials → définir un mot de
passe → première connexion : configuration TOTP.
