#!/usr/bin/env bash
# Non-regression : automatisation de la remontee de posture (piste d3).
# - _install_posture_timer ecrit un service + un timer systemd corrects (ExecStart report-posture,
#   OnCalendar parametrable, EnvironmentFile optionnel), dans un repertoire parametrable.
# - phase_firewall appelle cmd_report_posture (best-effort) puis _install_posture_timer.
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"

SNIPPET=$(awk '/^# \(Re\)installe le timer systemd/{f=1} f{print} f&&/^_install_posture_timer\(\) \{/{g=1} g&&/^}/{exit}' "$INSTALLER")
[[ "$SNIPPET" == *"_install_posture_timer()"* ]] || { echo "FAIL: extraction impossible"; exit 1; }

pass=0; fail=0
ok(){ printf 'ok   : %s\n' "$1"; ((pass++)) || true; }
ko(){ printf 'FAIL : %s\n' "$1"; ((fail++)) || true; }

TMP=$(mktemp -d)
# Harnais : systemctl mocke (pour que 'command -v systemctl' reussisse et ne fasse rien),
# unites redirigees vers un repertoire temporaire via SYSTEMD_UNIT_DIR.
SN="$SNIPPET" SYSTEMD_UNIT_DIR="$TMP" BRAND_NAME="SENTINEL" SENTINEL_ETC="/etc/sentinel" \
POSTURE_REPORT_TIME="hourly" bash -c '
  systemctl(){ :; }
  eval "$SN"
  _install_posture_timer
' 2>/dev/null

svc="$TMP/sentinel-posture.service"; tmr="$TMP/sentinel-posture.timer"
[[ -f "$svc" ]] && ok "service genere" || ko "service manquant"
[[ -f "$tmr" ]] && ok "timer genere" || ko "timer manquant"
grep -q 'ExecStart=/usr/local/sbin/sentinel-soc report-posture' "$svc" \
  && ok "ExecStart appelle report-posture" || ko "ExecStart incorrect"
grep -q 'Type=oneshot' "$svc" && ok "service oneshot" || ko "pas oneshot"
grep -q 'EnvironmentFile=-/etc/sentinel/sentinel-soc.conf' "$svc" \
  && ok "EnvironmentFile optionnel (prefixe -)" || ko "EnvironmentFile incorrect"
grep -q 'NoNewPrivileges=yes' "$svc" && ok "NoNewPrivileges durci" || ko "NoNewPrivileges absent"
grep -q 'OnCalendar=hourly' "$tmr" && ok "OnCalendar parametrable (hourly)" || ko "OnCalendar incorrect"
grep -q 'WantedBy=timers.target' "$tmr" && ok "timer installe dans timers.target" || ko "WantedBy absent"

# OnCalendar personnalise
SN="$SNIPPET" SYSTEMD_UNIT_DIR="$TMP" BRAND_NAME="X" SENTINEL_ETC="/e" \
POSTURE_REPORT_TIME="*-*-* 06:00:00" bash -c 'systemctl(){ :; }; eval "$SN"; _install_posture_timer' 2>/dev/null
grep -q 'OnCalendar=\*-\*-\* 06:00:00' "$tmr" && ok "OnCalendar respecte POSTURE_REPORT_TIME" || ko "OnCalendar non pris en compte"

# Sans systemd -> ne fait rien, retour 0
rm -f "$TMP"/*
SN="$SNIPPET" SYSTEMD_UNIT_DIR="$TMP" bash -c '
  PATH=/nonexistent
  eval "$SN"
  _install_posture_timer
' 2>/dev/null && [[ -z "$(ls -A "$TMP")" ]] && ok "sans systemctl : aucune unite, retour 0" || ko "devrait degrader sans systemctl"

# Cablage phase_firewall : report-posture puis _install_posture_timer
awk '/^phase_firewall\(\) \{/{f=1} f{print} f&&/^}/{exit}' "$INSTALLER" > "$TMP/pf.txt"
grep -q 'cmd_report_posture || true' "$TMP/pf.txt" && ok "phase_firewall appelle cmd_report_posture (best-effort)" || ko "auto-appel report-posture absent"
grep -q '_install_posture_timer' "$TMP/pf.txt" && ok "phase_firewall (re)installe le timer" || ko "timer non cable dans phase_firewall"

rm -rf "$TMP"
echo "----"
echo "posture-timer : $pass reussis, $fail echoues"
[[ "$fail" -eq 0 ]]
