#!/usr/bin/env bash
# SENTINEL-AGENTIC-SOC — pack de contenu enterprise · installateur opt-in.
#
# Ajoute, A COTE de la plateforme, le contenu de niveau entreprise :
#   - feeds CTI abuse.ch (ThreatFox/URLhaus/Feodo)   -> store IOC
#   - catalogue Atomic Red Team (BAS)                 -> module Pentest/BAS
#   - sources de regles Sigma/YARA curees             -> rule-sync
#   - playbooks de reponse a incident                 -> module Playbooks
#
# Idempotent. stdlib only (PyYAML installe uniquement si la capacite Atomic est
# activee). N'active une capacite que si CONTENT_ENABLED + son flag sont a true.
#
# Usage : sudo ./install-content.sh [-c /chemin/sentinel-soc.conf]
set -euo pipefail

PREFIX="/opt/sentinel-soc/content"
VAR_DIR="/var/lib/sentinel-soc/content"
ENV_FILE="/etc/sentinel-soc/content.env"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SVC_USER="sentinel-ai"
CONF=""

log() { printf '\033[36m[content]\033[0m %s\n' "$*" >&2; }
warn() { printf '\033[33m[content] %s\033[0m\n' "$*" >&2; }
die() { printf '\033[31m[content] %s\033[0m\n' "$*" >&2; exit 1; }
_truthy() { case "$(printf '%s' "${1:-}" | tr '[:upper:]' '[:lower:]')" in 1|true|yes|on) return 0 ;; *) return 1 ;; esac; }

while [ $# -gt 0 ]; do
  case "$1" in
    -c|--config) CONF="${2:-}"; shift 2 ;;
    -h|--help) grep -E '^#( |$)' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "option inconnue: $1" ;;
  esac
done
[ "$(id -u)" -eq 0 ] || die "a lancer en root (sudo)."

for f in "$CONF" /etc/sentinel-soc/sentinel-soc.conf "$ENV_FILE"; do
  if [ -n "$f" ] && [ -f "$f" ]; then
    log "configuration: $f"
    set -a
    # shellcheck disable=SC1090
    . "$f"
    set +a
  fi
done

: "${CONTENT_ENABLED:=false}"
: "${CONTENT_CTI_ENABLED:=false}"
: "${CONTENT_ATOMIC_ENABLED:=false}"
: "${CONTENT_RULES_ENABLED:=false}"
: "${CONTENT_PLAYBOOKS_ENABLED:=false}"
: "${CTI_DIR:=$VAR_DIR/intel}"
: "${CTI_TTL_DAYS:=30}"
: "${ATOMIC_DIR:=/opt/atomic-red-team/atomics}"

# 1) deploie les modules + contenu
log "installation dans $PREFIX"
install -d -m 0755 "$PREFIX" "$PREFIX/playbooks"
for m in sentinel_cti_feeds.py sentinel_atomic.py sentinel_playbooks.py sentinel_vex.py sentinel_reg_timer.py sentinel_detections.py sentinel_content.py rule-sources.json; do
  [ -f "$SRC_DIR/$m" ] || die "fichier manquant: $SRC_DIR/$m"
  install -m 0644 "$SRC_DIR/$m" "$PREFIX/$m"
done
install -m 0644 "$SRC_DIR"/playbooks/*.json "$PREFIX/playbooks/"

# 2) CLI
cat > /usr/local/bin/sentinel-content <<EOF
#!/usr/bin/env bash
set -a
[ -f /etc/sentinel-soc/sentinel-soc.conf ] && . /etc/sentinel-soc/sentinel-soc.conf
[ -f $ENV_FILE ] && . $ENV_FILE
set +a
exec python3 "$PREFIX/sentinel_content.py" "\$@"
EOF
chmod 0755 /usr/local/bin/sentinel-content
log "CLI installee : sentinel-content"

# 3) env file (jamais ecrase)
if [ ! -f "$ENV_FILE" ]; then
  install -d -m 0750 /etc/sentinel-soc
  cat > "$ENV_FILE" <<EOF
# SENTINEL-AGENTIC-SOC — pack de contenu (defaut: desactive)
CONTENT_ENABLED=${CONTENT_ENABLED}
CONTENT_CTI_ENABLED=${CONTENT_CTI_ENABLED}
CONTENT_ATOMIC_ENABLED=${CONTENT_ATOMIC_ENABLED}
CONTENT_RULES_ENABLED=${CONTENT_RULES_ENABLED}
CONTENT_PLAYBOOKS_ENABLED=${CONTENT_PLAYBOOKS_ENABLED}
CTI_DIR=${CTI_DIR}
CTI_TTL_DAYS=${CTI_TTL_DAYS}
# ABUSECH_AUTH_KEY=...        # cle gratuite abuse.ch (requise pour ThreatFox/URLhaus)
ATOMIC_DIR=${ATOMIC_DIR}
RULE_SOURCES=${PREFIX}/rule-sources.json
PLAYBOOKS_DIR=${PREFIX}/playbooks
EOF
  chmod 0640 "$ENV_FILE"
  log "fichier d'environnement cree : $ENV_FILE"
else
  log "fichier d'environnement existant conserve : $ENV_FILE"
fi

install -d -m 0750 "$VAR_DIR" "$CTI_DIR"
id "$SVC_USER" >/dev/null 2>&1 && chown -R "$SVC_USER":"$SVC_USER" "$VAR_DIR" || warn "utilisateur $SVC_USER absent."

python3 -m py_compile "$PREFIX"/sentinel_*.py || die "echec de compilation."
log "modules valides."

# 4) PyYAML pour Atomic (optionnel, seulement si active)
if _truthy "$CONTENT_ENABLED" && _truthy "$CONTENT_ATOMIC_ENABLED"; then
  if ! python3 -c "import yaml" 2>/dev/null; then
    log "installation de PyYAML (requis pour le catalogue Atomic)"
    pip3 install --break-system-packages --quiet pyyaml || \
      warn "PyYAML non installe — le catalogue Atomic utilisera le parseur de secours."
  fi
  if [ ! -d "$ATOMIC_DIR" ]; then
    warn "Atomic Red Team absent de $ATOMIC_DIR. Clonez-le (MIT) :"
    warn "  git clone --depth 1 https://github.com/redcanaryco/atomic-red-team /opt/atomic-red-team"
  fi
fi

# 5) feeds CTI planifies (systemd) si actives
have_systemd() { command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; }
if _truthy "$CONTENT_ENABLED" && _truthy "$CONTENT_CTI_ENABLED"; then
  if have_systemd && id "$SVC_USER" >/dev/null 2>&1; then
    install -m 0644 "$SRC_DIR/systemd/sentinel-content-cti.service" /etc/systemd/system/
    install -m 0644 "$SRC_DIR/systemd/sentinel-content-cti.timer" /etc/systemd/system/
    systemctl daemon-reload
    systemctl enable --now sentinel-content-cti.timer
    log "feeds CTI planifies (timer quotidien)."
  else
    warn "CTI active mais systemd/utilisateur indisponible — timer non installe."
  fi
fi

log "pack de contenu installe. Etat : sentinel-content status"
