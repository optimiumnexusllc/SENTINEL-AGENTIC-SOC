#!/usr/bin/env bash
# Test unitaire de _nginx_up_or_die (phase reverse_proxy de l'installateur).
# Reproduit l'incident "nginx.service is not active, cannot reload" : on prouve
# que le frontal démarre proprement OU échoue avec un diagnostic actionnable,
# jamais par un reload obscur sur service inactif.
#
# Stratégie : extraire la seule fonction du gros script et la sourcer avec des
# mocks pilotés par variables d'environnement (ss, nginx, systemctl, journalctl).
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"
FN=$(sed -n '/^_nginx_up_or_die() {/,/^}/p' "$INSTALLER")
[[ -n "$FN" ]] || { echo "FAIL: fonction _nginx_up_or_die introuvable"; exit 1; }

pass=0; fail=0
# run <attendu_rc> <motif_attendu> <VARS...> : exécute la fonction dans un sous-shell
# isolé avec les mocks, compare le code de sortie et le texte produit.
run() {
  local want_rc="$1" want_msg="$2"; shift 2
  local out rc
  out=$(env "$@" bash -c '
    set -Eeuo pipefail
    log(){ printf "%s\n" "$*"; }
    die(){ printf "DIE: %s\n" "$*" >&2; exit 1; }
    retry(){ shift 2; "$@"; }
    ss(){ local port="${3##*:}"; eval "printf \"%s\" \"\${HOLDER_${port}:-}\""; [[ -n "${port}" ]]; }
    nginx(){ printf "nginx: configuration file test %s\n" "${NGINX_T_MSG:-is successful}"; return "${NGINX_T_RC:-0}"; }
    journalctl(){ printf "journal nginx (mock)\n"; }
    systemctl(){
      case "$1 $2" in
        "enable -q") return 0 ;;
        "restart nginx") return "${RESTART_RC:-0}" ;;
        "is-active --quiet") return "${ACTIVE_RC:-0}" ;;
        *) return 0 ;;
      esac
    }
    '"$FN"'
    _nginx_up_or_die
  ' 2>&1) && rc=0 || rc=$?
  if [[ "$rc" == "$want_rc" ]] && grep -qE "$want_msg" <<<"$out"; then
    printf 'ok   : %s\n' "$want_msg"; ((pass++)) || true
  else
    printf 'FAIL : attendu rc=%s /%s/, obtenu rc=%s : %s\n' "$want_rc" "$want_msg" "$rc" "$out"; ((fail++)) || true
  fi
}

# 1) Chemin heureux : aucun port pris, config OK, restart OK, service actif.
run 0 "is successful"

# 2) Port 80 tenu par un autre service -> échec nommant le coupable.
run 1 "port 80 deja utilise par : apache2" \
  'HOLDER_80=LISTEN 0 511 0.0.0.0:80 0.0.0.0:* users:(("apache2",pid=42,fd=6))'

# 3) Port 443 tenu par un autre service -> échec nommant le coupable.
run 1 "port 443 deja utilise par : haproxy" \
  'HOLDER_443=LISTEN 0 511 *:443 *:* users:(("haproxy",pid=99,fd=7))'

# 4) nginx déjà sur le port (son propre nom) -> PAS un conflit, on démarre.
run 0 "is successful" \
  'HOLDER_80=LISTEN 0 511 0.0.0.0:80 0.0.0.0:* users:(("nginx",pid=7,fd=6))'

# 5) Configuration nginx invalide -> on ne touche pas au service.
run 1 "configuration nginx invalide" NGINX_T_RC=1 NGINX_T_MSG="failed"

# 6) nginx ne démarre pas (restart échoue) -> diagnostic + journal.
run 1 "n'a pas pu demarrer" RESTART_RC=1

# 7) Démarré mais inactif juste après -> échec honnête (pas de faux succès).
run 1 "inactif juste apres" ACTIVE_RC=3

echo "----"
echo "nginx-up : $pass réussis, $fail échoués"
[[ "$fail" -eq 0 ]]
