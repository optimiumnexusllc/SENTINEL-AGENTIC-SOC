#!/usr/bin/env bash
# Test de _bootstrap_check_requested : bootstrap.sh reconnait les alias de
# diagnostic (check / --check / --check-only) et coupe vers 'install check'
# sans lancer le deploiement. Fonction pure extraite du script.
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BOOT="$HERE/../bootstrap.sh"
FN=$(sed -n '/^_bootstrap_check_requested() {/,/^}/p' "$BOOT")
[[ -n "$FN" ]] || { echo "FAIL: _bootstrap_check_requested introuvable"; exit 1; }

pass=0; fail=0
want() {
  local expect="$1"; shift
  local out
  out=$(bash -c '
    set -Eeuo pipefail
    '"$FN"'
    _bootstrap_check_requested "$@"
  ' _ "$@" 2>&1) || out="<erreur>"
  if [[ "$out" == "$expect" ]]; then
    printf 'ok   : [%s] -> "%s"\n' "$*" "$expect"; ((pass++)) || true
  else
    printf 'FAIL : [%s] attendu "%s" obtenu "%s"\n' "$*" "$expect" "$out"; ((fail++)) || true
  fi
}

want ""       --force
want ""       -c config/sentinel-soc.conf
want ""       # aucun argument
want check    check
want check    --check
want check    --check-only
want check    --force --check-only      # present parmi d'autres
want check    -y check                  # present en 2e position

echo "----"
echo "bootstrap-check : $pass réussis, $fail échoués"
[[ "$fail" -eq 0 ]]
