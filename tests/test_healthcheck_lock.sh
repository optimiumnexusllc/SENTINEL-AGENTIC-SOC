#!/usr/bin/env bash
# Test unitaire de _console_tls_ok (healthcheck "console via frontal TLS").
# Reproduit l'incident du log d'installation : plateforme VERROUILLEE, le frontal sert
# volontairement 503 (page de verrouillage) sur /app/login, et le controle le lisait
# comme une panne. On prouve que la sonde est desormais consciente du verrouillage :
#   - verrouillee : 503 => succes ; 200 => echec (le verrouillage ne serait pas applique)
#   - deverrouillee : 200/302 => succes ; 503 ou timeout => echec honnete
#
# Strategie (identique a test_nginx_up.sh) : extraire les fonctions reelles du gros
# script et les sourcer avec un curl simule et un LOCK_FLAG pilotes par l'environnement.
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"
FN_CODE=$(sed -n '/^_console_tls_code() {/,/^}/p' "$INSTALLER")
FN_OK=$(sed -n '/^_console_tls_ok() {/,/^}/p' "$INSTALLER")
[[ -n "$FN_CODE" ]] || { echo "FAIL: fonction _console_tls_code introuvable"; exit 1; }
[[ -n "$FN_OK" ]] || { echo "FAIL: fonction _console_tls_ok introuvable"; exit 1; }
FN="$FN_OK"   # _console_tls_code est remplacee par un mock

pass=0; fail=0
# run <attendu_rc> <description> <VARS...> : LOCK (chemin existant ou vide) + CODE simule.
run() {
  local want_rc="$1" desc="$2"; shift 2
  local rc
  env "$@" bash -c '
    set -Eeuo pipefail
    LOCK_FLAG="${LOCK:-/nexiste/pas}"
    _console_tls_code(){ printf "%s" "${CODE:-000}"; }
    '"$FN"'
    _console_tls_ok
  ' >/dev/null 2>&1 && rc=0 || rc=$?
  if [[ "$rc" == "$want_rc" ]]; then
    printf 'ok   : %s\n' "$desc"; ((pass++)) || true
  else
    printf 'FAIL : %s (attendu rc=%s, obtenu rc=%s)\n' "$desc" "$want_rc" "$rc"; ((fail++)) || true
  fi
}

LOCKED=$(mktemp); trap 'rm -f "$LOCKED"' EXIT

# Deverrouillee : la mire doit repondre.
run 0 "deverrouillee + 200 -> succes" CODE=200
run 0 "deverrouillee + 302 -> succes" CODE=302
run 1 "deverrouillee + 503 -> echec (console injoignable)" CODE=503
run 1 "deverrouillee + timeout(000) -> echec" CODE=000

# Verrouillee : le 503 de la page de verrouillage est le bon comportement.
run 0 "verrouillee + 503 -> succes (page de verrouillage servie)" LOCK="$LOCKED" CODE=503
run 1 "verrouillee + 200 -> echec (verrouillage non applique)" LOCK="$LOCKED" CODE=200
run 1 "verrouillee + timeout(000) -> echec" LOCK="$LOCKED" CODE=000

echo "----"
echo "healthcheck-lock : $pass reussis, $fail echoues"
[[ "$fail" -eq 0 ]]
