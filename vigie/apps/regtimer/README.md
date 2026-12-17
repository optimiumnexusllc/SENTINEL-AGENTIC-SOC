# regtimer — service minuteur réglementaire

Expose en HTTP le calcul des échéances de notification UE (CRA art. 14, NIS2
art. 23, DORA art. 19, RGPD art. 33/34). Le métier est la **source unique**
citée EUR-Lex de [`packages/content/reg_timer.py`](../../packages/content/reg_timer.py) ;
ce service ne fait que l'exposer pour que l'API NestJS n'en duplique pas la
logique réglementaire.

> Calcul d'échéances, **non un avis juridique**. Les indicateurs de rôle
> (fabricant, entité essentielle/importante, entité financière) sont **déclarés**
> par le tenant (table `tenant_profile`), jamais déduits.

## API

| Méthode | Route | Rôle |
| --- | --- | --- |
| `GET`  | `/healthz` | sonde de vivacité |
| `POST` | `/v1/regtimer/assess` | `{incident, now?}` → `{assessment, skeleton, markdown}` |

Service **interne** (pas d'auth propre) : appelé par l'API sur le réseau interne,
jamais exposé publiquement.

## Lancer

```bash
REGTIMER_HOST=127.0.0.1 REGTIMER_PORT=8099 python3 -I server.py
```

## Tester

```bash
python3 -I -m unittest discover -s tests -v
```
