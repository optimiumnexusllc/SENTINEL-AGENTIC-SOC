#!/usr/bin/env bash
# =============================================================================
#  SENTINEL-AGENTIC-SOC — bootstrap de déploiement all-in-one
# -----------------------------------------------------------------------------
#  Déploie toute la plateforme (SIEM Wazuh + indexeur + dashboard + moteur IA +
#  SOAR + modules SOC + console unifiée) en une seule commande, de façon
#  idempotente (ré-exécutable sans danger).
#
#  Depuis le dépôt cloné :
#      sudo ./bootstrap.sh
#      sudo ./bootstrap.sh -c config/sentinel-soc.conf
#
#  En une ligne (sans cloner) :
#      curl -fsSL https://raw.githubusercontent.com/optimiumnexusllc/SENTINEL-AGENTIC-SOC/main/bootstrap.sh | sudo bash
#
#  Tous les arguments sont transmis tels quels à l'installateur
#  (ex. --force, --dry-run, -y, --only <phases>).
#
#  Diagnostic rapide (lecture seule, sans rien installer) :
#      sudo ./bootstrap.sh check            (ou --check / --check-only)
# =============================================================================
set -Eeuo pipefail

REPO_RAW="https://raw.githubusercontent.com/optimiumnexusllc/SENTINEL-AGENTIC-SOC/main"
INSTALLER_REL="install/sentinel-agentic-soc-install.sh"
C_G=$'\033[0;32m'; C_Y=$'\033[0;33m'; C_R=$'\033[0;31m'; C_B=$'\033[0;36m'; C_0=$'\033[0m'
log()  { printf '%s[bootstrap]%s %s\n' "$C_B" "$C_0" "$*" >&2; }
ok()   { printf '%s[bootstrap]%s %s\n' "$C_G" "$C_0" "$*" >&2; }
warn() { printf '%s[bootstrap]%s %s\n' "$C_Y" "$C_0" "$*" >&2; }
die()  { printf '%s[bootstrap]%s %s\n' "$C_R" "$C_0" "$*" >&2; exit 1; }

# Reconnait les alias de diagnostic (check / --check / --check-only) parmi les
# arguments. Affiche "check" si l'un d'eux est present, sinon rien. Pur/testable.
_bootstrap_check_requested() {
  local a
  for a in "$@"; do
    case "$a" in check | --check | --check-only) echo check; return 0 ;; esac
  done
}

# --- 1) pré-requis ----------------------------------------------------------
[[ "$(id -u)" -eq 0 ]] || die "à lancer en root : sudo ./bootstrap.sh"

if [[ -r /etc/os-release ]]; then . /etc/os-release; fi
case "${ID:-}:${VERSION_ID:-}" in
  ubuntu:22.04|ubuntu:24.04|debian:11|debian:12) ok "OS supporté : ${PRETTY_NAME:-$ID $VERSION_ID}" ;;
  *) warn "OS non validé (${PRETTY_NAME:-inconnu}) — supporté : Ubuntu 22.04/24.04, Debian 11/12. On continue." ;;
esac

mem_gb=$(awk '/MemTotal/{printf "%d", $2/1024/1024}' /proc/meminfo 2>/dev/null || echo 0)
[[ "$mem_gb" -ge 7 ]] || warn "RAM détectée ${mem_gb} Go — 8 Go minimum recommandés (indexeur + modèle IA)."
disk_gb=$(df -BG --output=avail / 2>/dev/null | tail -1 | tr -dc '0-9' || echo 0)
[[ "${disk_gb:-0}" -ge 40 ]] || warn "Espace disque ${disk_gb} Go sur / — 50 Go recommandés."

for bin in curl tar systemctl; do command -v "$bin" >/dev/null || die "binaire requis absent : $bin"; done

# --- 2) localiser l'installateur (local sinon téléchargement) ---------------
here="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || echo /tmp)"
installer=""
if [[ -f "$here/$INSTALLER_REL" ]]; then
  installer="$here/$INSTALLER_REL"
  ok "installateur local : $installer"
else
  installer="$(mktemp /tmp/sentinel-install.XXXXXX.sh)"
  log "téléchargement de l'installateur depuis le dépôt…"
  curl -fsSL "$REPO_RAW/$INSTALLER_REL" -o "$installer" \
    || die "téléchargement impossible — vérifiez l'accès réseau à raw.githubusercontent.com"
  chmod +x "$installer"
  ok "installateur téléchargé : $installer"
fi

# contrôle d'intégrité de surface (c'est bien notre installateur)
grep -q 'SENTINEL_VERSION=' "$installer" || die "fichier téléchargé invalide (pas l'installateur SENTINEL)."
ver="$(grep -m1 'SENTINEL_VERSION=' "$installer" | sed -E 's/.*"([0-9.]+)".*/\1/')"
ok "SENTINEL-AGENTIC-SOC installer v${ver}"

# --- 3a) diagnostic rapide (lecture seule) si demandé -----------------------
bash -n "$installer" || die "l'installateur a échoué au contrôle de syntaxe (fichier corrompu ?)."
if [[ -n "$(_bootstrap_check_requested "$@")" ]]; then
  log "diagnostic préflight (lecture seule) — aucune installation"
  exec bash "$installer" check
fi

# --- 3b) lancer l'installation (idempotente) --------------------------------
log "démarrage du déploiement — journal dans /var/log/sentinel-soc/"
exec bash "$installer" "$@"
