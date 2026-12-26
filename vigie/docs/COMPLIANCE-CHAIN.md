# Chaîne probante Vigie — tamper-evidence de bout en bout

Ce document récapitule la **chaîne de preuve** de Vigie : comment chaque export de
conformité et chaque instantané de parc deviennent **infalsifiables et vérifiables
par un tiers**, et comment l'intégrité est **supervisée sur cinq fronts
indépendants**. Tout se vérifie côté auditeur avec `openssl` et des outils POSIX,
**sans faire confiance à Vigie**.

## 1. La garantie

Un registre d'exports (`export_log`) est un **journal chaîné append-only** : chaque
entrée scelle la précédente (`entry_hash = sha256(prev_hash || contenu canonique)`).
La **tête** de ce registre est **scellée** (HMAC-SHA256) puis **horodatée** (jeton
RFC 3161 d'une autorité d'horodatage), et **archivée dans un coffre WORM** immuable.

Conséquence : une ré-écriture, même cohérente, de l'historique produit une tête
différente de celles déjà **ancrées** chez un tiers — donc **détectable**. La
garantie ne tient toutefois que si l'ancrage est **régulier et frais** : c'est
l'objet de la supervision (section 3).

## 2. La chaîne, étape par étape

| Étape | Mécanisme | Où |
|---|---|---|
| Registre chaîné | `export_log` append-only (`prev_hash` / `entry_hash`), `GRANT SELECT,INSERT` + `REVOKE UPDATE,DELETE` | `packages/db/schema.sql` |
| Sceau | HMAC-SHA256 de la tête + `key_id` (empreinte `sha256(clé)[0:16]`) versionnant la clé | `apps/api/src/compliance/seal.ts` |
| Horodatage | jeton RFC 3161 (TSA), encodeur DER maison | `apps/api/src/compliance/tsa.ts` |
| Archive WORM | PUT S3 SigV4 (client maison), objet immuable | `apps/api/src/compliance/archive.ts` |
| Isolation | RLS fail-closed par tenant ; tables globales (export_log, anchor_log) hors RLS mais append-only | `packages/db/test_rls.sql` (**12 contrôles**) |

![Tête de chaîne scellée + horodatée](screenshots/head.png)

## 3. Cinq fronts de supervision de l'intégrité

1. **Opérateur (à la demande)** — bouton *Ancrer maintenant* au portail →
   `POST /export-log/anchor` scelle + horodate + archive la tête. Dégradation
   honnête : `archived:false` si le coffre n'est pas configuré.
   ![Ancrage à la demande](screenshots/anchor-now.png)
2. **Planifié** — CronJob quotidien `vigie-anchor` (jeton machine, rôle platform) ;
   code de sortie ≠ 0 si la tête n'a pas pu être archivée → alerte `VigieAncrageEchoue`.
   ![Ancrage planifié](screenshots/anchor-cron.png)
3. **Historique** — table append-only `anchor_log` + `GET /export-log/anchors` ;
   le portail affiche le *dernier ancrage*.
   ![Historique des ancrages](screenshots/anchor-log.png)
4. **Fraîcheur** — métrique `vigie_anchor_last_success_timestamp_seconds` sur
   `/metrics` + alerte `VigieAncrageObsolete` si aucun ancrage réussi depuis > 48 h
   (détecte un CronJob arrêté *silencieusement*).
   ![Fraîcheur d'ancrage](screenshots/anchor-freshness.png)
5. **Sonde d'intégrité** — `GET /integrityz` (fail-closed) recalcule la chaîne ;
   CronJob `vigie-integrity-check` + alerte `VigieRegistreRompu` si rompue ou
   invérifiable. Le portail affiche l'état (ok/rompue).
   ![Supervision de l'intégrité](screenshots/integrity.png)
   ![Sonde automatique](screenshots/probe.png)

**Vue agrégée (décision).** `GET /compliance/posture` (lecture seule) condense ces
signaux — intégrité de la chaîne, scellement + horodatage de la tête, fraîcheur du
dernier ancrage — en **un verdict déterministe** pour un RSSI/auditeur :
`ok` (intègre et pleinement attesté, ou registre vide), `degraded` (intègre mais une
garantie manque : tête non scellée/horodatée, ancrage absent ou trop ancien au-delà
du seuil de 48 h), `broken` (chaîne rompue — preuve non opposable). Chaque écart est
listé dans `findings`. Le portail l'affiche en tête du panneau d'intégrité et exporte
un **rapport markdown** (`?download=1`) à joindre à un dossier d'audit. Agrégation
pure et testée, seuil de fraîcheur aligné sur l'alerte d'ancrage.

![Posture de conformité agrégée](screenshots/compliance-posture.png)

## 4. Côté auditeur : le bundle auto-suffisant

`GET /archive-export` produit **un seul tar.gz** contenant les relevés scellés, le
snapshot de posture, `anchors.json` (historique), `MANIFEST(.sha256)`, `INDEX.json`
scellé et **`VERIFY.md`** (la notice). Tout est couvert par le MANIFEST.

![Bundle d'audit](screenshots/audit-bundle.png)

Chaîne de vérification (hors ligne, openssl/POSIX, aucun jq) :

```bash
sha256sum -c MANIFEST.sha256                                  # 1. transport
scripts/verify-archive-batch.sh . --keyring keyring.txt       # 2. relevés + snapshot (clé par key_id)
scripts/verify-anchor.sh head.json --keyring keyring.txt --ca <ca.pem>  # 3. une ancre (clé par key_id)
scripts/verify-anchor-coverage.sh anchors.json --strict       # 4. couverture dans le temps
```

![Vérificateur de couverture](screenshots/anchor-coverage.png)

L'opérateur produit ce bundle **sans CLI** depuis le portail (*Exporter le bundle
d'audit*).

![Export au portail](screenshots/portal-export.png)

## 5. Endpoints (préfixe `/v1`, rôle `platform` sauf `/integrityz` public)

| Endpoint | Rôle |
|---|---|
| `POST /platform/compliance/export-log/anchor` | ancre la tête (scelle + horodate + WORM) |
| `GET /platform/compliance/export-log/anchors` | historique des ancrages |
| `GET /platform/compliance/export-log/head` | tête scellée + horodatée (`?download=1`) |
| `GET /platform/compliance/export-log/verify` | vérifie la chaîne |
| `GET /platform/compliance/posture` | posture agrégée (verdict + constats ; `?download=1` → rapport .md via le portail) |
| `GET /platform/compliance/archive-export` | bundle d'audit (tar.gz) |
| `GET /integrityz` | sonde publique fail-closed |
| `GET /metrics` | métriques (dont fraîcheur d'ancrage) |

## 6. Garanties de test

- Isolation RLS : **12 contrôles** (`packages/db/test_rls.sql`).
- API : **279** tests (dont e2e du bundle, de l'ancrage, de l'historique, de la posture).
- Portail : **143** tests (panneau d'intégrité, export, ancrage, posture, SLA, acceptation, registre, audit, incidents).
- Scripts auditeur : testés (`scripts/test-anchor-coverage.sh`), prouvés
  conformes→0 / falsifiés→1.
- Déploiement : overlays prod + actif/actif + actif/passif validés `kubeconform` ;
  sondes + alertes présentes dans les trois topologies (smoke CI).

## 7. Rotation de la clé de sceau

Le `key_id` (empreinte `sha256(clé)[0:16]`) versionne chaque sceau (tête, relevés,
index, snapshot). Lors d'une rotation, on **conserve** l'ancienne clé et on rebâtit
le trousseau d'audit :

```bash
scripts/build-keyring.sh --key "$CLE_COURANTE" --keys-file old-keys.txt > keyring.txt
```

Les vérificateurs (`verify-anchor.sh`, `verify-archive.sh`, `verify-archive-batch.sh`)
prennent `--keyring keyring.txt` et choisissent la clé **par `key_id`** — les
artefacts d'avant comme d'après la rotation restent vérifiables. Détails : RUNBOOK §13.

*Document de référence tenu à jour avec le code.*
