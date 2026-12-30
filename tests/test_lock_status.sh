#!/usr/bin/env bash
# Test unitaire de cmd_lock_status (CLI 'sentinel-soc lock-status').
# Verrouille deux regressions remontees par un usage reel :
#   1) le seuil d'inactivite s'INTERPOLE (bug : guillemets simples -> litteral
#      ${AUTOLOCK_IDLE_MINUTES} affiche) ;
#   2) verrouillee, la sortie donne la commande de deverrouillage actionnable
#      (sudo sentinel-soc unlock), au lieu de laisser l'admin editer le drapeau a la main.
#
# Strategie : extraire la fonction reelle de l'installateur et l'executer avec un
# LOCK_FLAG / AUTOLOCK_DIR temporaires et des mocks (systemctl) pilotes par l'env.
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"
FN=$(sed -n '/^cmd_lock_status() {/,/^}/p' "$INSTALLER")
[[ -n "$FN" ]] || { echo "FAIL: fonction cmd_lock_status introuvable"; exit 1; }

pass=0; fail=0
# run <description> <LOCKED 0|1> <POC 0|1> <attendu_motif> <refuse_motif|->
run() {
  local desc="$1" locked="$2" poc="$3" want="$4" deny="$5"
  local dir out; dir=$(mktemp -d)
  [[ "$locked" == "1" ]] && : >"$dir/locked"
  [[ "$poc" == "1" ]] && : >"$dir/poc-locked"
  out=$(env AUTOLOCK_ENABLED=true AUTOLOCK_IDLE_MINUTES=30 AUTOLOCK_SHELL=true \
        AUTOLOCK_SHELL_TMOUT=900 POC_MODE=false \
        LOCK_FLAG="$dir/locked" AUTOLOCK_DIR="$dir" bash -c '
    set -Eeuo pipefail
    is_true(){ case "${1,,}" in true|oui|1|on) return 0;; *) return 1;; esac; }
    systemctl(){ return 1; }  # timer inactif (neutre pour ces assertions)
    cmd_poc_status(){ :; }
    '"$FN"'
    cmd_lock_status
  ' 2>&1) || true
  rm -rf "$dir"
  local okmsg=1
  grep -qE "$want" <<<"$out" || okmsg=0
  if [[ "$deny" != "-" ]] && grep -qE "$deny" <<<"$out"; then okmsg=0; fi
  if [[ "$okmsg" == "1" ]]; then printf 'ok   : %s\n' "$desc"; ((pass++)) || true
  else printf 'FAIL : %s\n--- sortie ---\n%s\n--------------\n' "$desc" "$out"; ((fail++)) || true; fi
}

# 1) Le seuil s'interpole (pas de litteral ${...}).
run "seuil d'inactivite interpole (30 min)" 0 0 'seuil 30 min' '\$\{AUTOLOCK_IDLE_MINUTES\}'
# 2) Deverrouillee : pas de consigne de deverrouillage.
run "deverrouillee -> pas de ligne Deverrouillage" 0 0 'Etat plateforme +deverrouillee' 'Deverrouillage'
# 3) Verrouillee (autolock) : commande unlock donnee, sans mention de code.
run "verrouillee -> sudo sentinel-soc unlock" 1 0 'Deverrouillage +sudo sentinel-soc unlock' 'code super-administrateur'
# 4) Verrouillee PoC : commande unlock + code requis.
run "verrouillee PoC -> unlock + code requis" 1 1 'sudo sentinel-soc unlock +\(code super-administrateur requis\)' '-'

echo "----"
echo "lock-status : $pass reussis, $fail echoues"
[[ "$fail" -eq 0 ]]
