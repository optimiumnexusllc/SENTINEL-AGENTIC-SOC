# Haute disponibilité & clustering

Vigie est conçu sans point de défaillance unique, sur deux régimes :

| Tier | Régime | Mécanisme |
| --- | --- | --- |
| API, regtimer, portail (stateless) | **Actif/actif** | ≥ 2 répliques, HPA (2→N), étalement multi-zones/nœuds, PDB |
| PostgreSQL — écritures | **Actif/passif** | 1 primaire + standbys, 1 **standby synchrone**, bascule auto sans perte |
| PostgreSQL — lectures | **Actif/actif** | réplicas en lecture (service `-ro`), séparation lecture/écriture applicative |

## Tier stateless (actif/actif)

Chaque service tourne en plusieurs répliques derrière un `Service` ClusterIP :

- **Autoscaling** (`hpa.yaml`) : `minReplicas: 2` (jamais d'instance unique),
  montée jusqu'à 10 (API) selon le CPU.
- **Étalement** : `topologySpreadConstraints` sur la zone *et* le nœud +
  `podAntiAffinity` → les répliques ne se concentrent pas sur un nœud/une zone.
- **Interruptions** : `PodDisruptionBudget minAvailable: 1` protège des drains.
- **Mises à jour** : rolling update `maxUnavailable: 0` ; le trafic ne va à une
  réplique que lorsque `/readyz` passe (lequel teste la base).

Les services étant sans état, perdre une réplique (ou une zone) ne coupe pas le
service : les autres absorbent la charge, l'HPA recrée les manquantes.

## Tier données (actif/passif + réplicas de lecture)

Cluster **CloudNativePG** `vigie-pg` (`db-cluster.yaml`) : 3 instances, 1
standby **synchrone** (`minSyncReplicas: 1`) ⇒ chaque commit est confirmé par un
standby avant acquittement → **bascule sans perte**. L'opérateur promeut
automatiquement un standby si le primaire tombe (`primaryUpdateStrategy:
unsupervised`), et met à jour les services :

- `vigie-pg-rw` → le primaire (écritures) ; exposé via un **pooler PgBouncer**
  (`vigie-pg-pooler-rw`, mode transaction).
- `vigie-pg-ro` → les réplicas (lectures).

Anti-affinité activée : les instances se répartissent sur des nœuds distincts.

### Séparation lecture/écriture applicative

`DbService` (apps/api) tient **deux pools** :

- `withTenant(...)` → **primaire** (`PGHOST` = pooler `-rw`) pour toute écriture ;
- `withTenantRead(...)` → **réplicas** (`PG_RO_HOST` = `-ro`) en transaction
  `BEGIN READ ONLY` : montée en charge des lectures *et* garde-fou (une écriture
  sur ce chemin est rejetée par PostgreSQL). Si `PG_RO_HOST` est absent, repli
  transparent sur le primaire.

Les endpoints de lecture (listes vulnérabilités/incidents/runs, profil, actifs,
dossier de notification) passent par le chemin lecture ; l'ingestion, les
décisions SOAR, l'enrôlement et la déclaration de profil par le primaire.

> Les lectures peuvent accuser un léger retard de réplication (cohérence à terme).
> C'est acceptable pour l'affichage ; les décisions à effet lisent/écrivent sur
> le primaire.

## Runbook — bascule & montée en charge

- **Panne du primaire** : CNPG promeut le standby synchrone (quelques secondes) ;
  `vigie-pg-rw` pointe le nouveau primaire ; l'API reconnecte via le pool.
  Vérifier `kubectl cnpg status vigie-pg`. Aucune action manuelle attendue.
- **Perte d'une zone** : les répliques stateless des autres zones servent ; HPA
  recrée les manquantes ; au moins un réplica PG survit (anti-affinité).
- **Montée en charge** : l'HPA ajuste les répliques ; pour les lectures, ajouter
  des instances au cluster PG augmente la capacité du service `-ro`.
- **Mise à jour PG** : `primaryUpdateStrategy: unsupervised` applique en rolling
  (standbys d'abord, bascule, puis ex-primaire).

## Prérequis cluster (hors dépôt)

- Opérateur **CloudNativePG** installé.
- ConfigMap `vigie-schema` : `kubectl create configmap vigie-schema
  --from-file=schema.sql=packages/db/schema.sql -n vigie-prod` (schéma + RLS,
  appliqué à l'init ; `vigie_app` n'est pas propriétaire → append-only/RLS tiennent).
- Secret `vigie-pg-vigie-app` (mot de passe du rôle applicatif, via OpenBao).
