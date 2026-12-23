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

## Clustering applicatif : élection de leader & conscience de rôle

Le tier stateless est actif/actif par nature, mais tout **travail singleton**
(émission groupée, balayages, futures tâches périodiques internes) ne doit
s'exécuter **qu'une fois**, quelle que soit la réplique. Vigie fournit une
**élection de leader** fondée sur les **verrous consultatifs PostgreSQL** —
aucun composant externe (pas de ZooKeeper/etcd dédié) :

- `DbService.withLeadership(nom, fn)` pose un verrou consultatif de **transaction**
  (`pg_try_advisory_xact_lock`) partagé par toutes les répliques. Une seule
  l'obtient ; les autres voient `ran=false` et s'abstiennent. Le verrou est
  relâché automatiquement au `COMMIT`/`ROLLBACK` — **aucun verrou fantôme** même
  si la réplique leader meurt pendant le travail.
- Des verrous de noms différents n'entrent pas en conflit (travaux parallèles).

**Conscience de rôle** — `GET /v1/cluster/status` (rôle admin/plateforme) expose,
pour supervision HA :

| Champ | Sens |
| --- | --- |
| `instance` | identité de la réplique d'API (`POD_NAME`) |
| `node_role` | `primary` / `standby` — rôle du nœud PostgreSQL atteint (`pg_is_in_recovery()`) |
| `in_recovery` | le nœud est un standby en récupération |
| `read_replicas` | des réplicas de lecture sont configurés (actif/actif en lecture) |
| `leadership_capable` | l'élection de leader (advisory lock) est opérante |

En actif/passif, la région passive renvoie `node_role=standby` tant qu'elle n'est
pas promue : un outil de supervision distingue sans ambiguïté la région active.

## Topologies de déploiement (overlays Kustomize)

| Overlay | Topologie | Particularités |
| --- | --- | --- |
| `overlays/prod` | région unique | 3 répliques API, cluster PG HA |
| `overlays/active-active` | **actif/actif** multi-zone | répartition **stricte** par zone (`DoNotSchedule`), 6 répliques API, PDB `minAvailable: 2`, identité de pod injectée |
| `overlays/active-passive` | **actif/passif** inter-région | cluster PG en **mode réplica** (streaming depuis le primaire), API/portail **tièdes**, promotion à la bascule |

Les trois overlays sont rendus (`kustomize build`) et validés par schéma
(`kubeconform -strict`, CRD CloudNativePG inclus) en intégration continue ; les
invariants HA sont contrôlés par `deploy/validate_ha.py`.

### Actif/passif inter-région

La région passive réplique en continu via un **cluster CloudNativePG réplica**
(`spec.replica.enabled: true`, `bootstrap.pg_basebackup` depuis le primaire,
`externalClusters` pointant `vigie-pg-rw` de la région active). Elle reste en
**lecture seule** jusqu'à promotion. Les répliques d'API/portail y sont *tièdes*
(présentes mais minimales) ; le LB global n'y route aucune écriture tant que la
région est passive. **Bascule** : promouvoir le cluster réplica puis monter les
répliques (RUNBOOK §9).

## Prérequis cluster (hors dépôt)

- Opérateur **CloudNativePG** installé.
- ConfigMap `vigie-schema` : `kubectl create configmap vigie-schema
  --from-file=schema.sql=packages/db/schema.sql -n vigie-prod` (schéma + RLS,
  appliqué à l'init ; `vigie_app` n'est pas propriétaire → append-only/RLS tiennent).
- Secret `vigie-pg-vigie-app` (mot de passe du rôle applicatif, via OpenBao).
