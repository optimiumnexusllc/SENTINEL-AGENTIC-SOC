# Vigie — Runbook d'exploitation

Procédures d'exploitation reliées aux scripts et manifests **réellement livrés**.
Chaque chemin et commande cité ici est vérifié par `docs/validate_runbook.py`
(exécuté en CI) : ce runbook ne peut pas référencer un artefact inexistant.

> Convention : les commandes sont données depuis la racine du dépôt. Les secrets
> (identifiants DB, jetons) proviennent d'**OpenBao**, jamais du dépôt.

## 1. Reprise après sinistre (bascule PostgreSQL)

En production, **CloudNativePG** (`vigie/deploy/kustomize/base/db-cluster.yaml`,
3 instances dont 1 standby **synchrone**) orchestre la bascule. La garantie
RPO=0 se **rejoue** à la demande :

```bash
runuser -u postgres -- bash vigie/deploy/dr/dr-drill.sh
```

Le drill monte un primaire + un standby synchrone, provoque un sinistre, promeut
le standby et vérifie qu'aucune transaction committée n'est perdue (sort en
erreur sinon). Détail : `vigie/deploy/dr/README.md`.

## 2. Vérifier l'intégrité de la chaîne d'approvisionnement

Avant d'installer un binaire d'agent sur un hôte :

```bash
vigie/scripts/verify-binary.sh <binaire> <bundle.cosign> <SHA256SUMS>
```

Reconstruire les binaires de façon reproductible (mêmes octets) :

```bash
vigie/scripts/build-binaries.sh
```

En cluster, l'admission est **contraignante** (Kyverno) :
`vigie/deploy/policy/kyverno/verify-images.yaml` (signature + provenance SLSA +
SBOM) et `vigie/deploy/policy/kyverno/require-digest-pinned.yaml` (épinglage par
digest). Contrôle structurel : `python3 -I vigie/deploy/policy/validate_policy.py`.

## 3. Répondre à un incident (SOAR, 4-eyes)

L'IA propose, le code vérifie : les actions à effet passent une garde
déterministe (`vigie/apps/api/src/soar/soar.service.ts`). Un répondeur approuve
ou rejette ; l'opération est **idempotente** (rejouer la même décision ne la
réapplique pas, une décision contraire est un conflit) :

```
POST /v1/playbook-runs/{id}/actions/{actionId}/approve   # rôle responder
POST /v1/playbook-runs/{id}/actions/{actionId}/reject    # rôle responder
```

## 4. Suivre les échéances réglementaires

Échéances en cours (incidents ouverts, par urgence) et posture du parc :

```
GET /v1/incidents/deadlines        # tenant courant (admin/analyst)
GET /v1/platform/compliance        # parc entier (rôle plateforme)
```

Ces échéances sont calculées par le service **regtimer**
(`vigie/apps/regtimer`). S'il est indisponible, l'API renvoie 503 (échéances
jamais masquées) et la vue plateforme dégrade par tenant.

## 4b. Ingestion des détections SENTINEL (pont bus → Vigie)

Les détections **corrélées** publiées sur le topic `detections.<tenant>` du bus
SENTINEL (ex. pulvérisation `T1110.003`) remontent dans Vigie via l'endpoint
machine-à-machine :

```
POST /v1/ingest/detection        # rôle ingest ; en-tête Idempotency-Key recommandé
```

Le tenant est résolu depuis le **slug** porté par l'enveloppe OCSF-lite, validé contre
le registre des tenants (jamais du jeton — même modèle de confiance que
`ingest/wazuh`). Chaque détection crée un **incident** (sévérité dérivée du
`severity_id` OCSF) et enrôle un **plan SOAR** (le motif ATT&CK mappe le playbook, ex.
`pb-brute-force`). Idempotent via `ingest_receipt` : une redélivrance (bus au-moins-une-fois)
renvoie le même incident sans retraitement. Le pont s'authentifie avec un client machine
porteur du rôle `ingest` (secret via OpenBao).

## 5. Purge du registre d'idempotence

La rétention des reçus d'ingestion est automatique
(`vigie/deploy/kustomize/base/ingest-retention-cronjob.yaml`, purge quotidienne).
Purge manuelle (connexion de maintenance, rôle BYPASSRLS) :

```sql
SELECT purge_ingest_receipts(interval '30 days');
```

## 6. Migrer une installation Wazuh existante

```bash
vigie/packages/wazuh-migrate/bin/cli.ts   # vigie-wazuh-migrate (audit + migration)
```

Détail et options : `vigie/packages/wazuh-migrate/README.md`.

## 7. Valider le déploiement avant application

```bash
python3 -I vigie/deploy/validate_manifests.py   # structure des manifests
python3 -I vigie/deploy/validate_ha.py          # garanties HA
python3 -I vigie/deploy/policy/validate_policy.py
runuser -u postgres -- bash vigie/packages/db/run-rls-test.sh   # isolation RLS (9 contrôles)
```

## 8. Vérifier une archive de relevé (côté auditeur)

Prouver l'intégrité d'un relevé archivé (PDF scellé + reçu + jeton `.tsr`) **sans
Vigie ni rejouer la génération** — avec `openssl` seul :

```bash
vigie/scripts/verify-archive.sh <dossier-archive> [--key <cle-de-sceau>] [--ca <tsa-ca.pem>]
```

Le script reconnaît DEUX types d'archive. **Relevé** (`releve.pdf` + `receipt.json`)
: il confronte l'empreinte et le sceau entre le reçu et le PDF. **Snapshot** de
posture (`snapshot.json`) : il vérifie l'empreinte et le sceau de l'instantané ;
le recalcul de l'empreinte depuis le contenu canonique est assuré par le
vérificateur TS (`verify.ts` / `verifySnapshot`). Dans les deux cas, il recalcule
le HMAC si la clé est fournie, et valide l'horodatage RFC 3161 si le jeton
(`.tsr`) et la CA sont présents. Il sort en échec (code ≠ 0) au moindre contrôle
non concluant.

Pour auditer **tout un export du coffre** en une passe (relevés et snapshots
mêlés), utiliser le runner en lot :

```bash
vigie/scripts/verify-archive-batch.sh <racine-export> [--key <cle>] [--ca <tsa-ca.pem>] [--csv audit.csv]
```

Il vérifie chaque archive avec `verify-archive.sh`, imprime un **rapport d'audit**
(type, verdict, empreinte, date, dossier), des totaux, et peut écrire un CSV. Il
sort en échec (code ≠ 0) si **au moins une** archive du lot est rejetée.

**Défense en profondeur** : l'export de Vigie porte un `MANIFEST.sha256` (format
`sha256sum`) et un `MANIFEST.json` signé (empreinte par fichier + sceau de
l'ensemble). Le runner contrôle d'abord l'**intégrité du transport** — aucun
fichier altéré ni manquant — via `sha256sum -c` AVANT la vérification
cryptographique, et rejette le lot si le manifeste n'est pas concluant. On peut
aussi le vérifier à la main : `cd <racine> && sha256sum -c MANIFEST.sha256`.

Portée honnête : cela atteste la cohérence et le scellement des artefacts, pas la
posture **vivante** du tenant (pour cela, ré-émettre via `POST /v1/compliance/issue`
et comparer les empreintes).

## 9. Bascule inter-région (actif/passif)

Promouvoir la **région passive** en région active (panne régionale ou exercice) :

```bash
# 1) État du cluster : rôle du nœud (standby attendu côté passif).
GET /v1/cluster/status                 # node_role=standby, in_recovery=true

# 2) Promouvoir le cluster PostgreSQL réplica (la région passive devient primaire).
kubectl cnpg promote vigie-pg -n vigie-passive

# 3) Monter les répliques tièdes à la cible active.
kubectl scale deploy/vigie-api -n vigie-passive --replicas=6
kubectl scale deploy/vigie-portal -n vigie-passive --replicas=3

# 4) Basculer le LB global vers la région promue, puis vérifier :
GET /v1/cluster/status                 # node_role=primary, in_recovery=false
```

### Ancrer et vérifier la tête du registre d'exports

La piste d'audit des exports est append-only, chaînée et **ancrable hors Vigie**.
Périodiquement, un auditeur sauvegarde la tête scellée + horodatée et la vérifie
plus tard, sans Vigie, avec `openssl` seul :

```bash
# Ancrer (sauvegarde chez un tiers) :
curl -H "Authorization: Bearer $TOK" .../v1/platform/compliance/export-log/head > head.json
# Vérifier une ancre passée :
vigie/scripts/verify-anchor.sh head.json --key <cle-de-sceau> --ca <tsa-ca.pem>
```

Le script confirme le sceau HMAC de la tête et, si une CA est fournie, que le
jeton RFC 3161 (décodé du champ `timestamp_token`, ou passé via `--tsr`) horodate
bien ce `head_hash`. Il sort en échec (code ≠ 0) si la tête est altérée. Ainsi,
même une ré-écriture complète du journal est détectable : la tête passée est
attestée par la TSA.

La région passive est décrite par `vigie/deploy/kustomize/overlays/active-passive`
(cluster PostgreSQL en mode réplica, streaming depuis le primaire). Avant
promotion, elle est en lecture seule ; `GET /v1/cluster/status` y renvoie
`node_role=standby`, ce qui permet à la supervision de distinguer les régions.

## 10. Émission groupée planifiée (archivage continu)

L'archivage des relevés est **automatique** : un CronJob
(`vigie/deploy/kustomize/base/issue-all-cronjob.yaml`, toutes les 6 h) exécute le
runner `vigie/deploy/kustomize/base/jobs/issue-all-runner.mjs`, qui obtient un
jeton machine (Keycloak, `client_credentials`, rôle `platform`) puis appelle
`POST /v1/platform/compliance/issue-all`. **Exécution unique garantie deux fois** :
`concurrencyPolicy: Forbid` (pas de Jobs qui se chevauchent) **et** la garde de
leadership côté API (verrou consultatif ; un `409` est traité comme un no-op).

Déclenchement manuel (hors planning) :

```bash
kubectl create job --from=cronjob/vigie-issue-all vigie-issue-all-manual -n vigie-prod
kubectl logs job/vigie-issue-all-manual -n vigie-prod   # [issue-all] OK leader=… issued=… archived=…
```

Prérequis (hors dépôt) : Secret `vigie-issueall-client` (`client_id` /
`client_secret`, via OpenBao) ; client Keycloak machine portant le rôle
`platform` et l'audience `vigie-api`. Le runner **ne masque jamais un échec** :
code de sortie ≠ 0 (donc Job en échec, visible) si le jeton ou l'API échoue.

## 11. Supervision automatique de l'intégrité du registre

La piste d'audit des exports (registre chaîné append-only) est surveillée **sans
intervention**. La sonde publique `GET /integrityz` de l'API (hors `/v1`, sans
jeton ; n'expose que l'état, aucune donnée tenant) renvoie `200` si la chaîne est
intègre et `503` (**fail-closed**) si elle est rompue **ou** invérifiable.

Un CronJob (`vigie/deploy/kustomize/base/integrity-check-cronjob.yaml`, toutes les
heures) appelle cette sonde avec `curl --fail` : un `503` fait échouer le Job, et
la `PrometheusRule` `vigie-integrity` (`vigie/deploy/kustomize/base/prometheus-rules.yaml`)
lève l'alerte **critique** `VigieRegistreRompu` sur `kube_job_status_failed`.

Vérification manuelle immédiate :

```bash
kubectl create job --from=cronjob/vigie-integrity-check vigie-integrity-manual -n vigie-prod
kubectl logs job/vigie-integrity-manual -n vigie-prod
```

En cas d'alerte : appeler `GET /v1/platform/compliance/export-log/verify`
(authentifié, rôle `platform`) pour obtenir l'entrée fautive et la raison, puis
contrôler les droits append-only de `export_log` et les dernières écritures. Le
portail affiche le même état (section « Intégrité de la piste d'audit »).

## 12. Ancrage planifié de la tête du registre (coffre WORM)

Pour que la garantie anti-réécriture tienne dans le temps, les têtes passées du
registre doivent être **archivées régulièrement** de façon immuable. Un CronJob
(`vigie/deploy/kustomize/base/anchor-cronjob.yaml`, quotidien) appelle
`POST /v1/platform/compliance/export-log/anchor` via le runner
`vigie/deploy/kustomize/base/jobs/anchor-runner.mjs` (jeton machine Keycloak,
rôle `platform`). L'API scelle + horodate la tête puis l'archive dans le coffre
WORM sous `anchors/<head_hash>/`.

Codes de sortie du runner : `0` = tête archivée ; `2` = tête NON archivée (coffre
non configuré ou PUT en échec) ; `1` = échec jeton/API. Un code ≠ 0 fait échouer le
Job et lève l'alerte `VigieAncrageEchoue`
(`vigie/deploy/kustomize/base/prometheus-rules.yaml`).

Déclenchement manuel :

```bash
kubectl create job --from=cronjob/vigie-anchor vigie-anchor-manual -n vigie-prod
kubectl logs job/vigie-anchor-manual -n vigie-prod   # [anchor] OK tête=… archivée=…
```

Prérequis : coffre configuré (`ARCHIVE_*` / credentials via OpenBao) et Secret
`vigie-issueall-client` (rôle `platform`). L'opérateur peut aussi ancrer à la
demande depuis le portail (section « Intégrité de la piste d'audit », bouton
**Ancrer maintenant**).

**Vérification côté auditeur (sans Vigie)** : exporter l'historique puis contrôler
la couverture temporelle avec `vigie/scripts/verify-anchor-coverage.sh` (aucune
dépendance : POSIX + `date`). Il confirme qu'il existe au moins un ancrage réussi,
qu'aucun trou entre deux ancrages ne dépasse le seuil, et que le dernier est frais.

```bash
curl -fsS -H "Authorization: Bearer $TOKEN" \
  https://<fqdn>/v1/platform/compliance/export-log/anchors > anchors.json
bash vigie/scripts/verify-anchor-coverage.sh anchors.json --max-gap-hours 48 --strict
```

Une ancre individuelle se vérifie par ailleurs avec `verify-anchor.sh` (openssl).

## 13. Rotation de la clé de sceau (sans casser l'auditabilité)

Le sceau porte un `key_id` (empreinte `sha256(clé)[0:16]`). Une rotation ne doit
donc PAS détruire l'ancienne clé : elle reste nécessaire pour vérifier les
artefacts émis avant la rotation.

1. Générer un nouveau secret et le poser dans le coffre (OpenBao) comme
   `COMPLIANCE_SIGNING_KEY` ; **conserver l'ancienne valeur** (versions OpenBao, ou
   un chemin `.../previous`). À partir de là, les nouveaux sceaux portent le nouveau
   `key_id` automatiquement — aucun changement de code.
2. Rebâtir le **trousseau d'audit** (courante + anciennes) pour les auditeurs :
   ```bash
   printf '%s\n' "$ANCIENNE_CLE" > /tmp/old-keys.txt   # une par ligne
   bash vigie/scripts/build-keyring.sh --key "$CLE_COURANTE" --keys-file /tmp/old-keys.txt > keyring.txt
   chmod 600 keyring.txt   # contient les clés : à protéger comme un secret
   ```
3. Distribuer `keyring.txt` aux auditeurs ; `verify-anchor.sh` / `verify-archive.sh`
   / `verify-archive-batch.sh` avec `--keyring keyring.txt` choisissent la bonne clé
   **par `key_id`**, pour une archive ou une ancre d'avant comme d'après la rotation.

Ne jamais journaliser une clé ni committer `keyring.txt`.

## 14. Consulter et exporter la posture de conformité

Pour un point de situation RSSI/audit en une requête (sans dérouler les cinq
fronts) :

```bash
curl -s -H "Authorization: Bearer $PLATFORM_TOKEN" \
  "$VIGIE_API/v1/platform/compliance/posture" | jq .verdict
# ok | degraded | broken
```

- `broken` → la chaîne est rompue : traiter en priorité (voir §11, alerte
  `VigieRegistreRompu`).
- `degraded` → le registre est intègre mais une garantie manque ; lire `findings`
  (tête non scellée/horodatée → §6/secrets ; ancrage absent ou trop ancien → §12).
- `ok` → chaîne intègre et pleinement attestée (ou registre vide).

Le seuil de fraîcheur d'ancrage (48 h) est aligné sur l'alerte `VigieAncrageObsolete`.
Au portail, le panneau *Intégrité de la piste d'audit* affiche ce verdict et propose
*Télécharger le rapport de posture (.md)* — un document autoportant (verdict,
constats, état de la chaîne) à joindre à un dossier d'audit.

## 15. Fraîcheur du renseignement (CTI)

Le signal CTI (KEV / exploité / EPSS) pilote le score de priorité (§7). Un signal
**périmé** (> 7 jours ; EPSS est réévalué quotidiennement, KEV fréquemment)
dégrade la confiance dans la priorisation.

Lire la fraîcheur d'une CVE :

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "$VIGIE_API/v1/cti/CVE-2026-1337" | jq '{present, stale, age_seconds, as_of}'
```

- `present=false` → aucun renseignement pour cette CVE (valeurs neutres) ;
- `stale=true` → signal présent mais périmé : rafraîchir via `POST /cti`.

**Rafraîchir un flux entier.** `POST /cti/bulk` (rôle `cti`) upserte un **lot** de
signaux en une requête — atomique (tout ou rien), idempotent, lot ≤ 1000. Le lot
est validé en amont : une CVE en double, une `epss` hors [0, 1] ou une `cve`
manquante rejette **tout** le lot en 400 (aucune application partielle). À préférer
aux appels unitaires pour un import KEV / abuse.ch.

```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  --data '{"signals":[{"cve":"CVE-2026-1337","kev":true,"epss":0.94}]}' \
  "$VIGIE_API/v1/cti/bulk" | jq .upserted
```

Au recalcul des priorités, la réponse porte `stale_cti` : le nombre de priorités
reposant sur un renseignement périmé. **Le score n'est pas modifié** (un KEV vrai
le reste probablement) — l'écart est *signalé* (réponse, bandeau portail, journal
d'audit), jamais appliqué en silence (CLAUDE.md §4/§5). Rafraîchir le CTI puis
relancer `POST /vulnerabilities/recompute`.

**Supervision du parc.** `/metrics` expose deux compteurs agrégés (aucune CVE,
aucun tenant) : `vigie_cti_signals_total` et `vigie_cti_signals_stale`. L'alerte
`VigieRenseignementPerime` (groupe `vigie-cti`, `expr: vigie_cti_signals_stale > 0`,
`for: 6h`) prévient quand des signaux se périment — même patron que
`VigieAncrageObsolete`. Réponse : rafraîchir le flux CTI puis relancer le recalcul.

## 16. Suivre les SLA de remédiation

Chaque vulnérabilité porte une échéance `sla_due` (posée au scoring selon la bande
P1..P4). Le résumé SLA du tenant :

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "$VIGIE_API/v1/vulnerabilities/sla" | jq '{open, overdue, due_soon, by_band}'
```

- `overdue` → échéance passée sur une vulnérabilité encore ouverte
  (`open`/`in_progress`) : à traiter en priorité, ventilé par bande dans `by_band`.
- `due_soon` → échéance dans moins de 72 h.
- `on_track` → dans les temps (ou sans échéance).

Une vulnérabilité `mitigated` ou `resolved` n'est plus soumise au SLA. Une
vulnérabilité `accepted` en sort **tant que son échéance d'acceptation est future**.

**Accepter un risque** (décision bornée, rôle responder) :

```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  --data '{"reason":"correctif planifié au prochain cycle","until":"2027-03-26T00:00:00Z"}' \
  "$VIGIE_API/v1/vulnerabilities/$ID/accept"
```

Garde-fous : justification ≥ 8 caractères, échéance **future** et **≤ 365 j** ;
l'approbateur (`sub`) et l'horodatage sont tracés. Une vuln hors tenant est
invisible (404). **À l'expiration de `until`, la vulnérabilité ré-entre
automatiquement dans le SLA** (comptée `open`/`overdue` partout : endpoint, métrique
parc, alerte) — une acceptation n'exempte jamais indéfiniment. Pour prolonger,
ré-accepter avec une nouvelle échéance justifiée.

Au **portail**, un responder accepte le risque directement depuis la page
*Vulnérabilités* : chaque ligne encore ouverte propose « Accepter le risque »
(justification + échéance). La validation reste côté API ; le résultat (succès,
400, 403, 404) est reflété en bandeau.

**Registre et audit.** Chaque acceptation est journalisée dans `audit_log`
(`action=risk_accept`, approbateur, `detail={id, until, reason}`) dans la **même
transaction** que la mise à jour : pas d'acceptation sans trace. Le registre des
acceptations en cours :

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "$VIGIE_API/v1/vulnerabilities/accepted" | jq '.[] | {cve, accepted_by, accepted_until, status}'
```

Statuts : `active`, `expiring_soon` (échéance < 72 h — renouveler ou corriger),
`expired` (échéance passée, la vuln a ré-entré le SLA). Trié par échéance croissante.
Au **portail**, ce registre s'affiche en bas de la page *Vulnérabilités* (section
« Acceptations de risque »), statut porté par le texte (WCAG), chargement résilient.

**Supervision du parc.** `/metrics` expose trois compteurs agrégés inter-tenant
(`vigie_vulnerabilities_open`, `vigie_vulnerabilities_overdue`,
`vigie_vulnerabilities_due_soon`), calculés par la fonction `parc_sla_metrics()`
(SECURITY DEFINER : comptes uniquement, jamais de ligne tenant — garanti par le
contrôle RLS 11). L'alerte `VigieSlaEnDepassement` (groupe `vigie-sla`,
`expr: vigie_vulnerabilities_overdue > 0`, `for: 1h`) prévient dès qu'une échéance
est dépassée sur le parc ; le détail par tenant reste derrière `/v1/vulnerabilities/sla`.

## 17. Santé opérationnelle de la plateforme (vue d'ensemble)

Pour un point de situation unique de l'exploitant, sans dérouler les quatre fronts :

```bash
curl -s -H "Authorization: Bearer $PLATFORM_TOKEN" \
  "$VIGIE_API/v1/platform/health/posture" | jq '{verdict, findings}'
```

- `verdict: ok` → les quatre fronts sont sains (ancrage frais, aucun signal CTI
  périmé, aucun dépassement de SLA de remédiation, aucun incident non acquitté).
- `verdict: degraded` → au moins un front en défaut ; `findings` liste chaque
  écart. Renvois : ancrage obsolète → §12 ; CTI périmé → §15 ; dépassement SLA
  remédiation → §16 ; incident non acquitté → §19.

Un parc jamais ancré n'est pas « dégradé » de ce seul fait. La réponse ne contient
que des comptes agrégés (aucune donnée tenant). Cette vue est **distincte** de
`/compliance/posture` (intégrité de la chaîne probante) et des sondes k8s publiques
(`/healthz`, `/readyz`, `/integrityz`).

## 18. Consulter la piste d'audit

Toutes les actions à effet (recalcul de priorités, acceptations de risque, actions
SOAR…) sont journalisées dans `audit_log` (append-only, tenant-scopé). Un **admin**
de l'organisation lit sa propre activité :

```bash
curl -s -H "Authorization: Bearer $ADMIN_TOKEN" \
  "$VIGIE_API/v1/audit?limit=100" | jq '.[] | {at, actor, action, target}'
# filtrer : /v1/audit?action=risk_accept
```

Réservé au rôle `admin` (donnée d'activité sensible ; un analyst reçoit 403).
Trié du plus récent au plus ancien ; pagination bornée (défaut 50, max 200). La
RLS garantit qu'un tenant ne voit **que** son activité. Le journal étant
append-only (UPDATE/DELETE révoqués même au rôle applicatif), il ne peut être
réécrit a posteriori.

Au **portail**, la piste d'audit (100 plus récentes) s'affiche dans la page
*Administration*, sous les agents enrôlés ; détail JSON borné, section visible
seulement si le chargement admin réussit (sinon l'avertissement de rôle s'affiche).

**Export pour auditeur.** `GET /v1/audit/export.csv` (rôle admin, mêmes filtres)
sérialise la piste en CSV **RFC 4180** (colonnes `at,actor,action,target,detail`).
Au portail, le lien « Exporter en CSV » de la page *Administration* télécharge le
fichier via le BFF (le jeton de session n'est jamais exposé au navigateur).

## 19. SLA de prise en charge des incidents

Chaque incident reçoit, dès sa création, une échéance d'acquittement `ack_due`
= `aware_at` + un délai selon la gravité (**S1 15 min, S2 1 h, S3 4 h, S4 24 h**).

Acquitter (prendre en charge) un incident :

```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  "$VIGIE_API/v1/incidents/$ID/ack"   # rôle responder
```

L'acquittement est **idempotent** (le premier fait foi), trace l'analyste et est
**audité** (`incident_ack`). Une vuln hors tenant est invisible (404). Le résumé :

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "$VIGIE_API/v1/incidents/sla" | jq '{open, overdue, due_soon, acknowledged, by_severity}'
```

`open` = incidents en attente de prise en charge (ni acquittés, ni contenus/clos) ;
`overdue` = délai d'acquittement dépassé ; ventilés par gravité. Pour sortir un
incident de l'attente : l'acquitter, ou faire progresser son statut (contained…).

Au **portail**, la page *Incidents* affiche le résumé SLA en bandeau (rouge si
dépassements) et un bouton « Acquitter » par incident ouvert (rôle responder) ;
le résultat (ok / 403 / 404) est reflété en bandeau.

**Supervision du parc.** `/metrics` expose trois compteurs agrégés inter-tenant
(`vigie_incidents_open`, `vigie_incidents_ack_overdue`, `vigie_incidents_ack_due_soon`),
calculés par `parc_incident_sla_metrics()` (SECURITY DEFINER : comptes uniquement,
jamais de ligne tenant — garanti par le contrôle RLS 12). L'alerte
`VigieIncidentNonAcquitte` (groupe `vigie-incidents`, `expr: vigie_incidents_ack_overdue > 0`,
`for: 10m`) prévient dès qu'un incident dépasse son délai d'acquittement.

---

## 20. Posture du tenant (tableau de bord)

Là où `/platform/health/posture` (§18) donne la vue **opérateur** (tous tenants),
`GET /dashboard/summary` porte désormais un verdict **par tenant**, dérivé des
mêmes règles SLA mais restreint aux lignes du tenant appelant.

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "$VIGIE_API/v1/dashboard/summary" | jq '.posture'
# { "verdict": "ok|degraded", "sla_overdue": N, "incidents_overdue": M, "findings": [...] }
```

`verdict` vaut `degraded` dès qu'au moins une vulnérabilité est hors délai SLA de
remédiation (§16) **ou** un incident hors délai d'acquittement (§19) ; sinon `ok`.
Les compteurs sont calculés côté serveur par `summarizeSla` / `summarizeIncidentSla`
sur les lignes du tenant — l'ancrage et le renseignement CTI sont **globaux**, donc
absents de cette vue tenant (ils restent dans la posture plateforme). Hors tenant :
rien n'est visible (isolation RLS, §2).

Au **portail**, l'accueil affiche un bandeau `role=status` : « Posture : à traiter »
(ambre) avec la liste des constats quand `degraded`, « Posture : dans les clous »
(vert) sinon — le sens passe par le libellé et la liste, jamais par la couleur seule
(WCAG 2.1 AA).

### Worklist « à traiter »

Le verdict dit *qu'il y a* du retard ; la worklist dit *lequel*. `GET /dashboard/worklist`
rend les éléments **réellement** en dépassement pour le tenant, chacun avec son retard :

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "$VIGIE_API/v1/dashboard/worklist" | jq '{vulnerabilities, incidents}'
# vulnerabilities[]: { id, cve, band, sla_due, overdue_seconds }
# incidents[]:       { id, ref, severity, ack_due, overdue_seconds }
```

Les deux listes sont triées **du plus en retard au moins en retard** (`overdue_seconds`
décroissant). La logique de dépassement n'est pas redéfinie : la worklist réutilise
`slaStatus` (§16) et `ackStatus` (§19) et ne garde que le statut `overdue` — même
source de vérité que la posture et les endpoints `/sla`. Lecture RLS tenant-scopée :
un autre tenant obtient une worklist vide. Au **portail**, l'accueil n'affiche le
panneau « À traiter » (liens vers `/vulnerabilities` et `/incidents`) que lorsque la
posture est dégradée.

---

## 21. Cycle de vie de l'incident (case management, MTTA/MTTR)

L'acquittement (§19) mesure la *prise en charge* ; le cycle de vie couvre la suite
— assignation d'un analyste, résolution, et temps moyens — cœur de la promesse
d'un SOC *managé*.

```bash
# Assigner un incident à un analyste (rôle responder, audité)
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"assignee":"analyste-7"}' "$VIGIE_API/v1/incidents/$ID/assign"

# Résoudre (clôture opérationnelle, idempotent, statut -> closed, audité)
curl -s -X POST -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/incidents/$ID/resolve"

# Temps moyens par tenant (MTTA/MTTR en minutes)
curl -s -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/incidents/metrics" | jq
# { mtta_minutes, mttr_minutes, resolved, resolution_overdue, unassigned_open, assigned_open }
```

`resolution_due` est posé à la création de l'incident (comme `ack_due`), selon la
gravité : **S1 4 h · S2 8 h · S3 24 h · S4 72 h**. `mtta_minutes` / `mttr_minutes`
valent **null** quand aucun incident n'a encore l'horodatage correspondant — on ne
publie pas de moyenne à zéro qui mentirait sur l'absence de mesure (CLAUDE.md §4).

Côté **supervision**, `/metrics` expose l'agrégat inter-tenant
(`vigie_incidents_mtta_minutes`, `vigie_incidents_mttr_minutes`,
`vigie_incidents_resolution_overdue`, `vigie_incidents_unassigned_open`) via la
fonction `parc_incident_lifecycle_metrics()` (SECURITY DEFINER : moyennes et comptes
uniquement, jamais de ligne tenant). L'alerte **VigieIncidentResolutionEnDepassement**
se déclenche sur `vigie_incidents_resolution_overdue > 0`. Assignation et résolution
sont **auditées** (`incident_assign`, `incident_resolve`) et **isolées par tenant**
(un incident hors tenant est invisible → 404 ; contrôle RLS 13).

---

## 22. Cycle de remédiation des vulnérabilités (MTTR)

Symétrique du cycle de vie des incidents (§21). Le SLA de remédiation (§16) mesure
le *respect des échéances* ; ce cycle couvre la *réalisation* — qui corrige, quand,
en combien de temps — et répond au KPI « mean time to remediate ».

```bash
# Assigner une vulnérabilité à un responsable (rôle responder, audité)
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"assignee":"op-sec-3"}' "$VIGIE_API/v1/vulnerabilities/$ID/assign"

# Marquer corrigée (idempotent, état -> resolved, audité)
curl -s -X POST -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/vulnerabilities/$ID/remediate"

# MTTR par tenant
curl -s -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/vulnerabilities/remediation-metrics" | jq
# { mttr_minutes, remediated, open, unassigned_open, assigned_open }
```

Le **MTTR** est la moyenne `created_at` (première détection) → `fixed_at`
(correction). Il vaut **null** tant qu'aucune vulnérabilité n'a été corrigée — on
ne publie pas un 0 trompeur (CLAUDE.md §4). Côté **supervision**, `/metrics` expose
l'agrégat inter-tenant (`vigie_vuln_mttr_minutes`, `vigie_vuln_remediated_total`,
`vigie_vuln_open`, `vigie_vuln_unassigned_open`) via `parc_vuln_remediation_metrics()`
(SECURITY DEFINER : moyennes et comptes, jamais de ligne tenant). L'alerte
**VigieVulnNonAssignees** se déclenche sur `vigie_vuln_unassigned_open > 0`.
Assignation et correction sont **auditées** (`vuln_assign`, `vuln_remediate`) et
**isolées par tenant** (hors tenant → 404 ; contrôle RLS 14).

---

## 23. Carte de score du tenant (capstone KPI)

Le capstone des métriques : une **note globale A→F** qui agrège les deux promesses
d'un SOC managé — répondre vite (§21) et remédier vite (§22).

```bash
curl -s -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/dashboard/scorecard" | jq
# { grade: "A".."F", score: 0..100, incidents:{...}, vulnerabilities:{...}, findings:[...] }
```

Le score part de **100** et retranche des **pénalités pondérées** :

| Manquement (par élément) | Pénalité |
|---|---|
| Incident non acquitté dans les délais | −5 |
| Incident non résolu dans les délais | −5 |
| Vulnérabilité hors délai de remédiation | −4 |
| Incident ouvert sans analyste | −2 |
| Vulnérabilité ouverte sans responsable | −1 |

La note découle du score : **A ≥ 90 · B ≥ 80 · C ≥ 70 · D ≥ 60 · F < 60**.
Le calcul est **déterministe** (même entrée → même note) et **tenant-scopé** (une
lecture RLS par table ; un tenant ne voit que sa propre note ; aucune donnée → A/100).
Les `findings` ne listent que les dimensions réellement en défaut. Au **portail**,
le badge `ScorecardBadge` ouvre le tableau de bord (note + KPI + constats ; le sens
passe par la lettre et le texte, jamais par la couleur seule).

---

## 24. Rapport exécutif (livrable archivable)

Le document que le client conserve : il consolide la carte de score (§23), les
temps moyens (§21-§22), la posture (§17) et le détail SLA en un rapport avec une
synthèse narrative.

```bash
curl -s -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/dashboard/report" | jq '{grade, score, summary}'
```

La **synthèse** est déterministe (3 à 5 lignes : note globale, MTTA/MTTR, priorité
sur les vulnérabilités **P1** hors délai, bilan des dépassements). Quand une moyenne
n'a pas d'échantillon, elle s'affiche « non mesuré » — jamais 0 (CLAUDE.md §4). Le
rapport est **tenant-scopé** (une lecture RLS par table, mutualisée avec le
scorecard via un helper interne).

Au **portail**, la page `/reports` rend le rapport en **document imprimable** :
tableaux par gravité (incidents) et par bande de priorité (vulnérabilités), et un
bouton « Imprimer / Exporter en PDF » qui appelle `window.print()`. Une règle CSS
`@media print` masque la navigation pour produire un PDF propre — **sans dépendance
de génération PDF côté serveur**. La page est liée depuis l'accueil du tableau de bord.

### Instantanés mensuels (historique + preuve de production)

Un CronJob **mensuel** (`report-snapshot-cronjob.yaml`, le 1er du mois à 04h33)
appelle `POST /v1/dashboard/report/snapshot-all` (rôle platform) qui **gèle**, pour
chaque tenant actif, le rapport exécutif du **mois précédent** dans la table
`report_snapshot`. Idempotent (au plus un instantané par tenant et période). Le tenant
consulte son historique et chaque rapport figé :

```bash
curl -s -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/dashboard/report/snapshots"            # liste
curl -s -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/dashboard/report/snapshots/2026-11"   # rapport figé
```

Cela donne un **historique immuable** (évolution de la note A→F mois après mois) et une
**preuve de production à l'heure** pour le SLA du service managé. Cloisonné par tenant
(RLS, contrôle 17). Génération manuelle d'une période précise :
`POST /v1/dashboard/report/snapshot-all?period=2026-11`.

Chaque instantané est **scellé** : un condensat **SHA-256** du rapport canonique
(clés triées) est posé à l'émission et exposé dans la liste. L'intégrité se vérifie à
tout moment :

```bash
curl -s -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/dashboard/report/snapshots/2026-11/verify"
# -> { "period":"2026-11", "digest":"sha256:…", "intact": true }
```

`intact:false` signale qu'un rapport archivé a été **altéré en base** après scellement
(le condensat recalculé ne colle plus). L'historique est ainsi **cryptographiquement
infalsifiable**, comme le relevé de conformité.

---

## 25. Outbox de notifications (alerter)

Dernier maillon de la boucle managée : après **mesurer** (§21-§22), **noter**
(§23) et **livrer** (§24), on **alerte**. L'outbox enregistre l'intention
d'alerte ; un dispatcher externe (webhook/email, hors périmètre de ce dépôt) la
consomme et pose `delivered_at`.

```bash
# Évaluer l'état et enregistrer les notifications manquantes (idempotent)
curl -s -X POST -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/notifications/scan"
# -> { "created": N, "kinds": [...] } ; un re-scan renvoie created=0

# Lister les alertes ouvertes, puis en acquitter une
curl -s -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/notifications?open=1" | jq
curl -s -X POST -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/notifications/$ID/ack"
```

**Déterministe avant effet** (CLAUDE.md §5) : `deriveNotifications` ne produit une
intention que pour un fait mesuré (posture dégradée, incidents non acquittés/non
résolus dans les délais, vulnérabilités hors SLA ou sans responsable). La sévérité
monte à `critical` quand des vulnérabilités **P1** sont hors délai.

**Idempotence** : un index unique partiel `notification (tenant_id, kind) WHERE
acknowledged_at IS NULL` garantit **au plus une notification ouverte par motif** ;
le `scan` insère en `ON CONFLICT DO NOTHING`, donc un re-scan ne crée aucun doublon.
Acquitter clôt l'occurrence (audité `notification_ack`) ; si le défaut persiste, un
scan ultérieur recrée une notification. **Isolation tenant** : la table est sous RLS
(contrôle 15) ; un tenant ne voit et n'acquitte que ses propres alertes. Au
**portail**, le panneau `NotificationsPanel` liste les alertes ouvertes en tête de
l'accueil (sévérité annoncée en toutes lettres, jamais par la couleur seule).

### Scan planifié (tous les tenants)

Un SOC managé ne dépend pas d'un appel manuel. `POST /v1/notifications/scan-all`
(rôle **platform**) évalue **tous les tenants actifs** et enregistre les alertes
manquantes. L'énumération lit le registre global (hors RLS) ; chaque scan reste
isolé sous le contexte RLS de son tenant.

```bash
curl -s -X POST -H "Authorization: Bearer $PLATFORM_TOKEN" "$VIGIE_API/v1/notifications/scan-all" | jq
# -> { "tenants": N, "created": M, "per_tenant": [ { "tenant": "...", "created": k }, … ] }
```

Un **CronJob horaire** (`notification-scan-cronjob.yaml`, runner
`jobs/notification-scan-runner.mjs`) le déclenche sans intervention, sur le même
modèle que l'émission groupée : jeton machine Keycloak (client_credentials, rôle
platform), secret via OpenBao, pod durci (non-root, FS en lecture seule,
capabilities droppées). L'opération étant **idempotente** (une notification ouverte
par motif), un chevauchement ou un re-run ne crée aucun doublon ;
`concurrencyPolicy: Forbid` évite simplement les Jobs inutiles en double.

### Livraison par webhook sortant signé

Le tenant configure un webhook pour **recevoir** ses alertes (pas seulement les
lire). Le secret sert à signer chaque livraison (HMAC-SHA256) et **n'est jamais
renvoyé** par l'API.

```bash
# Configurer (URL https ; http accepté uniquement en loopback ; secret >= 16 car.)
curl -s -X PUT -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"url":"https://hooks.example.com/vigie","secret":"xxxxxxxxxxxxxxxx"}' \
  "$VIGIE_API/v1/notifications/webhook"

# Livrer les notifications ouvertes non livrées (signées)
curl -s -X POST -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/notifications/dispatch"
# -> { "delivered": N, "failed": M, "skipped": false }
```

Chaque livraison est un `POST` du corps JSON canonique (notifications **triées par
id** → mêmes octets → même signature) avec l'en-tête **`X-Vigie-Signature:
sha256=<hmac>`**. Le destinataire vérifie la signature avec le secret partagé.
`delivered_at` n'est posé **que sur réponse 2xx** : pas de livraison fantôme ; en
cas d'échec la notification reste à livrer (recomptée). La livraison est
**idempotente** (filtre `delivered_at IS NULL`) : un re-dispatch ne relivre pas.

Côté **plateforme**, `POST /v1/notifications/dispatch-all` (rôle platform) livre
pour tous les tenants actifs ; le CronJob de §25 enchaîne `scan-all` **puis**
`dispatch-all`. Le secret webhook est stocké dans la ligne `tenant_profile` du
tenant (sous RLS) ; durcissement recommandé : coffre/KMS. L'URL doit être **https**
(http toléré uniquement vers le loopback, pour le développement et les tests).

#### Backoff et journal de livraison

Un endpoint en panne n'est **pas martelé** à chaque cycle. En cas d'échec, le
compteur `delivery_attempts` de la notification est incrémenté et sa prochaine
tentative repoussée d'un délai **exponentiel** (60 s, 300 s, 1500 s, … plafonné à
6 h). Le dispatcher ne resélectionne une notification que si elle est **due**
(`next_attempt_at` NULL ou échu) ; un re-dispatch immédiat après un échec rend donc
`delivered=0, failed=0` sans rappeler l'endpoint.

Chaque tentative (succès **ou** échec) est tracée dans le journal `webhook_delivery`
(cloisonné par RLS), consultable en lecture seule :

```bash
curl -s -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/notifications/deliveries?limit=50"
# -> [ { "id", "at", "ok", "http_status", "error", "count", "duration_ms" }, … ]
```

Le journal n'expose **ni le secret ni le corps livré** — seulement le statut, la
durée et l'erreur éventuelle, pour l'observabilité et le diagnostic.

La **rétention** du journal est automatique : un CronJob
(`vigie/deploy/kustomize/base/webhook-journal-retention-cronjob.yaml`, quotidien à
03h41) purge les tentatives de plus de **90 jours** via un rôle de maintenance
(BYPASSRLS), bornant la croissance de la table. Purge manuelle :

```sql
SELECT purge_webhook_deliveries(interval '90 days');
```

#### Supervision opérateur (Prometheus)

La santé de livraison est exposée **agrégée sur tout le parc** (comptes seulement,
jamais de donnée tenant) par l'endpoint public `/metrics`, via la fonction SECURITY
DEFINER `parc_webhook_delivery_metrics()` :

| Gauge | Sens |
| --- | --- |
| `vigie_webhook_deliveries_total` | tentatives de livraison (parc) |
| `vigie_webhook_delivery_failures_total` | tentatives échouées (non 2xx / réseau) |
| `vigie_webhook_pending_backoff` | notifications en attente de ré-essai (backoff en cours) |
| `vigie_webhook_configured_tenants` | tenants ayant configuré un webhook |

L'alerte **`VigieWebhookLivraisonEnBackoff`** (`prometheus-rules.yaml`) se déclenche
si `vigie_webhook_pending_backoff > 0` pendant 30 min : un webhook tenant échoue
durablement (endpoint en panne ou mal configuré). Le détail par tenant reste lisible
via `/v1/notifications/deliveries` (authentifié par tenant).

#### Ré-essai manuel après réparation

Quand l'endpoint est réparé, inutile d'attendre la fin du délai exponentiel :
`POST /v1/notifications/deliveries/retry` (rôle responder) **efface** `next_attempt_at`
des notifications en attente (sans toucher `delivery_attempts` — l'historique d'échecs
reste visible), puis **re-dispatche immédiatement**. Action **auditée**
(`webhook_delivery_retry`) et cloisonnée par tenant.

```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" "$VIGIE_API/v1/notifications/deliveries/retry"
# -> { "rearmed": N, "delivered": M, "failed": 0, "skipped": false }
```

---

*Ce runbook est tenu à jour avec le code : toute référence cassée fait échouer
`docs/validate_runbook.py` en intégration continue.*
