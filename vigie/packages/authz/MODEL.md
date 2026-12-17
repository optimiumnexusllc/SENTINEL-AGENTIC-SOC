# Vigie — Modèle d'autorisation

Autorisation à **deux niveaux** : (1) la RLS PostgreSQL garantit qu'aucune
donnée d'un autre tenant n'est jamais lue/écrite (barrière dure, cf.
`packages/db/schema.sql`) ; (2) le RBAC applicatif décide, **à l'intérieur** du
tenant, qui peut faire quoi. Les deux sont indépendants : un bug RBAC ne peut
pas franchir la frontière tenant.

## Principes

- `tenant_id` vient **toujours** de l'identité (jeton OIDC), **jamais** du corps de requête.
- Ressource hors tenant → **404** (ne pas révéler l'existence), jamais 403.
- Refus par défaut : toute action non explicitement permise est refusée.
- Tout refus et toute action sensible sont **journalisés** (audit_log, append-only).

## Rôles (dans un tenant)

| Rôle | Intention |
|---|---|
| `viewer` | Lecture seule (tableaux de bord, rapports) |
| `analyst` | Triage, enquête, ouverture/mise à jour d'incidents |
| `responder` | + exécution d'actions SOAR selon la matrice d'autonomie |
| `admin` | + gestion des utilisateurs/actifs du tenant, configuration |

Rôles **plateforme** (hors tenant, côté opérateur Vigie) : `platform_sre`,
`platform_support` — soumis au bris-de-glace et à un audit renforcé.

## Matrice (ressource × action × rôle)

| Ressource / action | viewer | analyst | responder | admin |
|---|:--:|:--:|:--:|:--:|
| assets : read | ✓ | ✓ | ✓ | ✓ |
| assets : write | | | | ✓ |
| vulnerabilities : read | ✓ | ✓ | ✓ | ✓ |
| vulnerabilities : change state | | ✓ | ✓ | ✓ |
| incidents : read | ✓ | ✓ | ✓ | ✓ |
| incidents : write | | ✓ | ✓ | ✓ |
| soar action : propose | | ✓ | ✓ | ✓ |
| soar action : execute | | | ✓ (matrice) | ✓ (matrice) |
| users : manage | | | | ✓ |
| reports : read | ✓ | ✓ | ✓ | ✓ |

## Matrice d'autonomie SOAR (§9 — défauts du dossier)

L'exécution d'une action dépend de son risque, pas seulement du rôle :

| Action | Défaut |
|---|---|
| Bloquer une IP | Auto (expiration 4 h) |
| Mettre en quarantaine un fichier | Auto sur poste · **approbation** sur serveur |
| Isoler un hôte | **Double approbation** |
| Désactiver un compte | Approbation |
| Supprimer / détruire | **Jamais** automatique |

## Implémentation (phase 1)

Le modèle est déclaratif et testé par une matrice `role × route × tenant` en CI
(critère de sortie phase 1 : 0 fuite inter-tenant, 0 action permise hors rôle).
Moteur candidat : OPA/Rego ou Casbin, chargé depuis ce modèle. À trancher en
ADR 0003.
