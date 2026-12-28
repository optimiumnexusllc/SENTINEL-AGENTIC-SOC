#!/usr/bin/env bash
# SENTINEL-AGENTIC-SOC — edition Scale · installateur opt-in (Couche 0+).
#
# Ajoute les capacites Scale A COTE de la plateforme mono-VM, sans rien y changer.
# Idempotent : relançable sans effet de bord. Par defaut backend fichier (aucune
# dependance, aucun Docker). N'installe QUE les capacites 'ga' explicitement
# activees dans la configuration (SCALE_ENABLED + le flag de la capacite).
#
# Usage :
#   sudo ./install-scale.sh [-c /chemin/sentinel-soc.conf]
#
# Pre-requis : la plateforme SENTINEL-AGENTIC-SOC deja installee (utilisateur
# sentinel-ai present). En l'absence de systemd ou de l'utilisateur, le script
# installe les fichiers et la CLI mais saute l'activation des services.
set -euo pipefail

SCALE_PREFIX="/opt/sentinel-soc/scale"
VAR_DIR="/var/lib/sentinel-soc/scale"
ENV_FILE="/etc/sentinel-soc/scale.env"
CONF=""
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SVC_USER="sentinel-ai"

log() { printf '\033[36m[scale]\033[0m %s\n' "$*" >&2; }
warn() { printf '\033[33m[scale] %s\033[0m\n' "$*" >&2; }
die() { printf '\033[31m[scale] %s\033[0m\n' "$*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    -c|--config) CONF="${2:-}"; shift 2 ;;
    -h|--help) grep -E '^#( |$)' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "option inconnue: $1" ;;
  esac
done

[ "$(id -u)" -eq 0 ] || die "a lancer en root (sudo)."

# --- charge la configuration (coeur + scale) pour connaitre les flags ----------
_truthy() { case "$(printf '%s' "${1:-}" | tr '[:upper:]' '[:lower:]')" in 1|true|yes|on) return 0 ;; *) return 1 ;; esac; }

load_conf() {
  local f
  for f in "$CONF" /etc/sentinel-soc/sentinel-soc.conf "$ENV_FILE"; do
    if [ -n "$f" ] && [ -f "$f" ]; then
      log "configuration: $f"
      set -a; # shellcheck disable=SC1090
      . "$f"; set +a
    fi
  done
}
load_conf

: "${SCALE_ENABLED:=false}"
: "${SCALE_BUS_ENABLED:=false}"
: "${SCALE_OCSF_ENABLED:=false}"
: "${BUS_BACKEND:=file}"
: "${BUS_DIR:=$VAR_DIR/bus}"
: "${ALERTS_JSON:=/var/ossec/logs/alerts/alerts.json}"
: "${BRIDGE_TOPIC:=events}"
: "${BUS_SEGMENT_BYTES:=8388608}"
: "${BUS_FSYNC:=false}"

# --- 1) deploie les modules + la CLI ------------------------------------------
log "installation des modules dans $SCALE_PREFIX"
install -d -m 0755 "$SCALE_PREFIX"
for m in sentinel_bus.py sentinel_ocsf.py sentinel_connectors.py sentinel_bench.py sentinel_bus_bridge.py sentinel_scale.py capabilities.py; do
  [ -f "$SRC_DIR/$m" ] || die "module manquant: $SRC_DIR/$m"
  install -m 0644 "$SRC_DIR/$m" "$SCALE_PREFIX/$m"
done

cat > /usr/local/bin/sentinel-scale <<EOF
#!/usr/bin/env bash
# Wrapper CLI edition Scale : charge la conf puis delegue au module Python.
set -a
[ -f /etc/sentinel-soc/sentinel-soc.conf ] && . /etc/sentinel-soc/sentinel-soc.conf
[ -f $ENV_FILE ] && . $ENV_FILE
set +a
exec python3 "$SCALE_PREFIX/sentinel_scale.py" "\$@"
EOF
chmod 0755 /usr/local/bin/sentinel-scale
log "CLI installee : sentinel-scale"

# --- 2) env file (cree s'il manque, jamais ecrase) ----------------------------
if [ ! -f "$ENV_FILE" ]; then
  install -d -m 0750 /etc/sentinel-soc
  cat > "$ENV_FILE" <<EOF
# SENTINEL-AGENTIC-SOC — edition Scale (capacites activables, defaut: desactivees)
SCALE_ENABLED=${SCALE_ENABLED}
# Couche 0 — bus semantique + normalisation OCSF-lite
SCALE_BUS_ENABLED=${SCALE_BUS_ENABLED}
SCALE_OCSF_ENABLED=${SCALE_OCSF_ENABLED}
BUS_BACKEND=${BUS_BACKEND}          # file (mono-VM, defaut) | kafka | redpanda
BUS_DIR=${BUS_DIR}
BUS_SEGMENT_BYTES=${BUS_SEGMENT_BYTES}
BUS_FSYNC=${BUS_FSYNC}
ALERTS_JSON=${ALERTS_JSON}
BRIDGE_TOPIC=${BRIDGE_TOPIC}
# BUS_KAFKA_BROKERS=broker1:9092,broker2:9092   # requis si BUS_BACKEND=kafka
EOF
  chmod 0640 "$ENV_FILE"
  log "fichier d'environnement cree : $ENV_FILE"
else
  log "fichier d'environnement existant conserve : $ENV_FILE"
fi

# --- 3) repertoires de donnees ------------------------------------------------
install -d -m 0750 "$VAR_DIR" "$BUS_DIR"
if id "$SVC_USER" >/dev/null 2>&1; then
  chown -R "$SVC_USER":"$SVC_USER" "$VAR_DIR"
else
  warn "utilisateur $SVC_USER absent — repertoires laisses a root (activation service ignoree)."
fi

# --- 4) compile-check des modules (fail-fast) ---------------------------------
if command -v python3 >/dev/null 2>&1; then
  python3 -m py_compile "$SCALE_PREFIX"/*.py || die "echec de compilation des modules Scale."
  log "modules Python valides."
fi

# --- 5) activation des services (seulement si active ET systemd dispo) --------
have_systemd() { command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; }

if _truthy "$SCALE_ENABLED" && _truthy "$SCALE_BUS_ENABLED"; then
  if have_systemd && id "$SVC_USER" >/dev/null 2>&1; then
    log "activation du pont d'ingestion (Couche 0)"
    install -m 0644 "$SRC_DIR/systemd/sentinel-scale-bridge.service" \
      /etc/systemd/system/sentinel-scale-bridge.service
    install -m 0644 "$SRC_DIR/systemd/sentinel-scale-retention.service" \
      /etc/systemd/system/sentinel-scale-retention.service
    install -m 0644 "$SRC_DIR/systemd/sentinel-scale-retention.timer" \
      /etc/systemd/system/sentinel-scale-retention.timer
    systemctl daemon-reload
    systemctl enable --now sentinel-scale-bridge.service
    systemctl enable --now sentinel-scale-retention.timer
    log "services actifs : sentinel-scale-bridge, sentinel-scale-retention.timer"
  else
    warn "SCALE_BUS_ENABLED=true mais systemd/utilisateur indisponible — services non actives."
  fi
else
  log "bus non active (SCALE_ENABLED/SCALE_BUS_ENABLED=false) — fichiers et CLI installes, services inactifs."
fi

log "edition Scale installee. Carte des capacites : sentinel-scale status"
