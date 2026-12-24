#!/usr/bin/env bash
# Test du vérificateur de couverture d'ancrage (verify-anchor-coverage.sh).
# Fige les cas : couverture OK, trou > seuil, obsolescence, aucun ancrage réussi,
# mode strict. Horloge figée via --now pour un résultat déterministe.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
V="$HERE/verify-anchor-coverage.sh"
NOW="$(date -u -d '2026-12-24T12:00:00Z' +%s)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
pass=0; fail=0

mk() { printf '%s' "$2" > "$TMP/$1"; }

mk ok.json '[{"id":"3","head_hash":"abc","archived":true,"object_key":"k","signed":true,"timestamped":true,"at":"2026-12-24T02:29:00Z"},{"id":"2","head_hash":"abc","archived":true,"object_key":"k","signed":true,"timestamped":true,"at":"2026-12-23T02:29:00Z"},{"id":"1","head_hash":"9f","archived":true,"object_key":"k","signed":true,"timestamped":true,"at":"2026-12-22T02:29:00Z"}]'
mk gap.json '[{"id":"2","head_hash":"abc","archived":true,"object_key":"k","signed":true,"timestamped":true,"at":"2026-12-24T02:29:00Z"},{"id":"1","head_hash":"9f","archived":true,"object_key":"k","signed":true,"timestamped":true,"at":"2026-12-20T02:29:00Z"}]'
mk stale.json '[{"id":"1","head_hash":"9f","archived":true,"object_key":"k","signed":true,"timestamped":true,"at":"2026-12-20T02:29:00Z"}]'
mk none.json '[{"id":"1","head_hash":"9f","archived":false,"object_key":null,"signed":true,"timestamped":true,"at":"2026-12-24T02:29:00Z"}]'
mk strict.json '[{"id":"1","head_hash":"9f","archived":true,"object_key":"k","signed":true,"timestamped":false,"at":"2026-12-24T02:29:00Z"}]'

check() { # <attendu_rc> <libellé> <fichier> [options...]
  local want="$1" label="$2" file="$3"; shift 3
  bash "$V" "$TMP/$file" --now "$NOW" "$@" >/dev/null 2>&1 && rc=0 || rc=$?
  if [ "$rc" = "$want" ]; then printf 'ok   : %s (rc=%s)\n' "$label" "$rc"; pass=$((pass+1))
  else printf 'FAIL : %s attendu rc=%s obtenu rc=%s\n' "$label" "$want" "$rc"; fail=$((fail+1)); fi
}

check 0 "couverture régulière et fraîche" ok.json
check 1 "trou entre ancrages > 48 h"      gap.json
check 1 "dernier ancrage obsolète"        stale.json
check 1 "aucun ancrage réussi"            none.json
check 0 "non-horodaté toléré sans strict" strict.json
check 1 "non-horodaté rejeté en strict"   strict.json --strict

echo "----"
echo "anchor-coverage : $pass réussis, $fail échoués"
[ "$fail" -eq 0 ]
