# Drill de reprise après sinistre (DR) — RPO/RTO rejoués

Critère de sortie phase 3 : **RPO/RTO rejoués**. `dr-drill.sh` est un drill
**réel et reproductible** qui reproduit localement la garantie de la production
(CloudNativePG : **1 standby synchrone**) et la **prouve par exécution**.

## Ce qu'il fait

1. Démarre un **primaire** PostgreSQL et un **standby** en réplication par flux,
   érigé en **synchrone** (`synchronous_standby_names`, `synchronous_commit=on`).
2. Insère N transactions **committées** : avec un standby synchrone, chaque
   `COMMIT` acquitté implique que le WAL est **déjà** sur le standby.
3. Simule un **sinistre** : arrêt **immédiat** du primaire (perte brutale).
4. **Promeut** le standby et mesure le temps jusqu'à acceptation d'écriture.
5. Vérifie qu'**aucune transaction committée n'est perdue** (RPO=0) et écrit un
   rapport (RPO, RTO, verdict). Sort en erreur si une seule ligne manque.

## Exécuter

```bash
runuser -u postgres -- bash vigie/deploy/dr/dr-drill.sh
# Variables : PGBIN, ROWS (déf. 500), BASE, REPORT, KEEP=1 pour conserver les données
```

## Résultat observé (dernier rejeu)

```
Transactions committées : 550
Récupérées après bascule : 550
Transactions perdues     : 0
RPO (perte committée)    : 0 (aucune perte)
RTO (sinistre->écriture) : 0.23s
Verdict         : OK — RPO=0, bascule sans perte
```

> Fidélité : le drill rejoue la **même garantie** que la prod (standby synchrone
> ⇒ RPO=0 sur transactions committées). En production, CloudNativePG orchestre la
> bascule et la re‑synchronisation ; les valeurs de RTO dépendent alors de
> l'orchestrateur et de l'infrastructure. Rien ici n'est simulé en façade : le
> sinistre, la promotion et la vérification sont réels (couverts en CI).
