#!/usr/bin/env bash
# Drill de reprise après sinistre (DR), REPRODUCTIBLE et REEL.
#
# Reproduit localement la garantie de la prod (CloudNativePG : 1 standby
# SYNCHRONE) : primaire + standby en réplication par flux synchrone, écritures
# committées, perte BRUTALE du primaire (arrêt immédiat), promotion du standby,
# puis vérification qu'AUCUNE transaction committée n'est perdue (RPO = 0) et
# mesure du temps de reprise (RTO).
#
# S'exécute en tant que postgres :
#   runuser -u postgres -- bash vigie/deploy/dr/dr-drill.sh
# Variables : PGBIN (déf. /usr/lib/postgresql/16/bin), ROWS (déf. 500),
#             BASE (déf. mktemp), REPORT (déf. BASE/dr-report.txt).
set -euo pipefail

PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
ROWS="${ROWS:-500}"
BASE="${BASE:-$(mktemp -d /tmp/vigie-dr.XXXXXX)}"
PRIMARY_DIR="$BASE/primary"
STANDBY_DIR="$BASE/standby"
PRIMARY_PORT=5455
STANDBY_PORT=5456
REPORT="${REPORT:-$BASE/dr-report.txt}"

log() { echo "[dr] $*"; }
psql_p() { "$PGBIN/psql" -qtAX -h 127.0.0.1 -p "$PRIMARY_PORT" -d postgres "$@"; }
psql_s() { "$PGBIN/psql" -qtAX -h 127.0.0.1 -p "$STANDBY_PORT" -d postgres "$@"; }

cleanup() {
  "$PGBIN/pg_ctl" -D "$STANDBY_DIR" stop -m immediate >/dev/null 2>&1 || true
  "$PGBIN/pg_ctl" -D "$PRIMARY_DIR" stop -m immediate >/dev/null 2>&1 || true
  [ "${KEEP:-0}" = "1" ] || rm -rf "$BASE"
}
trap cleanup EXIT

# ----------------------------------------------------------------- primaire
log "initdb du primaire"
"$PGBIN/initdb" -D "$PRIMARY_DIR" -U postgres --auth=trust >/dev/null

# synchronous_standby_names est posé APRÈS connexion du standby (sinon les
# premières écritures bloqueraient en attendant un standby inexistant).
cat >> "$PRIMARY_DIR/postgresql.conf" <<EOF
listen_addresses = '127.0.0.1'
port = $PRIMARY_PORT
wal_level = replica
max_wal_senders = 10
synchronous_commit = on
EOF
echo "host replication all 127.0.0.1/32 trust" >> "$PRIMARY_DIR/pg_hba.conf"
echo "host all all 127.0.0.1/32 trust" >> "$PRIMARY_DIR/pg_hba.conf"

"$PGBIN/pg_ctl" -D "$PRIMARY_DIR" -l "$BASE/primary.log" -w start >/dev/null
log "primaire démarré (port $PRIMARY_PORT)"

# Table applicative + baseline committée AVANT la mise en place du standby.
psql_p -c "CREATE TABLE dr_ledger (id bigserial PRIMARY KEY, note text NOT NULL, at timestamptz NOT NULL DEFAULT now());" >/dev/null
psql_p -c "INSERT INTO dr_ledger(note) SELECT 'baseline-' || g FROM generate_series(1,50) g;" >/dev/null

# ----------------------------------------------------------------- standby
log "pg_basebackup -> standby (synchrone, application_name=standby1)"
"$PGBIN/pg_basebackup" -D "$STANDBY_DIR" -R \
  -d "host=127.0.0.1 port=$PRIMARY_PORT user=postgres application_name=standby1" >/dev/null
cat >> "$STANDBY_DIR/postgresql.conf" <<EOF
port = $STANDBY_PORT
EOF
"$PGBIN/pg_ctl" -D "$STANDBY_DIR" -l "$BASE/standby.log" -w start >/dev/null
log "standby démarré (port $STANDBY_PORT)"

# Attendre que le standby soit connecté en flux, puis l'ériger en SYNCHRONE.
for _ in $(seq 1 50); do
  [ "$(psql_p -c "SELECT count(*) FROM pg_stat_replication WHERE application_name='standby1';")" = "1" ] && break
  sleep 0.2
done
psql_p -c "ALTER SYSTEM SET synchronous_standby_names = 'standby1';" >/dev/null
psql_p -c "SELECT pg_reload_conf();" >/dev/null

# Attendre que le standby soit bien SYNCHRONE côté primaire.
for _ in $(seq 1 30); do
  state="$(psql_p -c "SELECT sync_state FROM pg_stat_replication WHERE application_name='standby1';" || true)"
  [ "$state" = "sync" ] && break
  sleep 0.3
done
[ "$(psql_p -c "SELECT sync_state FROM pg_stat_replication WHERE application_name='standby1';")" = "sync" ] \
  || { log "ECHEC : standby non synchrone"; exit 1; }
log "standby confirmé SYNCHRONE"

# ----------------------------------------------------- écritures committées
# synchronous_commit=on + standby synchrone => chaque COMMIT renvoyé n'est
# acquitté qu'une fois le WAL reçu par le standby. Toute ligne committée EST
# donc déjà sur le standby (base du RPO=0).
log "insertion de $ROWS transactions committées (synchrones)"
psql_p -c "INSERT INTO dr_ledger(note) SELECT 'commit-' || g FROM generate_series(1,$ROWS) g;" >/dev/null
COMMITTED="$(psql_p -c "SELECT count(*) FROM dr_ledger;")"
log "lignes committées sur le primaire : $COMMITTED"

ON_STANDBY_BEFORE="$(psql_s -c "SELECT count(*) FROM dr_ledger;")"
log "lignes visibles sur le standby avant sinistre : $ON_STANDBY_BEFORE"

# --------------------------------------------- sinistre + promotion (RTO)
log "SINISTRE : arrêt IMMÉDIAT du primaire (perte brutale)"
T0="$(date +%s.%N)"
"$PGBIN/pg_ctl" -D "$PRIMARY_DIR" stop -m immediate -w >/dev/null 2>&1 || true

log "promotion du standby"
"$PGBIN/pg_ctl" -D "$STANDBY_DIR" promote >/dev/null
for _ in $(seq 1 100); do
  in_rec="$(psql_s -c "SELECT pg_is_in_recovery();" 2>/dev/null || echo t)"
  [ "$in_rec" = "f" ] && break
  sleep 0.1
done
[ "$(psql_s -c "SELECT pg_is_in_recovery();")" = "f" ] || { log "ECHEC : promotion non aboutie"; exit 1; }
# Confirme l'acceptation d'écriture (reprise effective).
psql_s -c "CREATE TABLE dr_post_promote(ok boolean);" >/dev/null
T1="$(date +%s.%N)"
RTO="$(awk "BEGIN{printf \"%.2f\", $T1-$T0}")"

# ------------------------------------------------------------ vérification
RECOVERED="$(psql_s -c "SELECT count(*) FROM dr_ledger;")"
LOST=$(( COMMITTED - RECOVERED ))
log "lignes sur le nouveau primaire après promotion : $RECOVERED"

{
  echo "=== Vigie — Rapport de drill DR ==="
  echo "Date            : $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "Topologie       : 1 primaire + 1 standby SYNCHRONE (miroir prod CloudNativePG)"
  echo "Transactions committées : $COMMITTED"
  echo "Récupérées après bascule : $RECOVERED"
  echo "Transactions perdues     : $LOST"
  echo "RPO (perte committée)    : $([ "$LOST" -eq 0 ] && echo '0 (aucune perte)' || echo "$LOST lignes PERDUES")"
  echo "RTO (sinistre->écriture) : ${RTO}s"
  echo "Verdict         : $([ "$LOST" -eq 0 ] && echo 'OK — RPO=0, bascule sans perte' || echo 'ECHEC — perte de données')"
} | tee "$REPORT"

[ "$LOST" -eq 0 ] || exit 1
log "DR DRILL OK (rapport : $REPORT)"
