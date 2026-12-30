#!/usr/bin/env bash
# Invariant de verrouillage du frontal TLS : TOUT bloc `location` qui proxifie vers un
# backend (proxy_pass ou include du snippet OSD) DOIT porter la garde `if (-f LOCK_FLAG)
# return 503`. Sinon la plateforme "verrouillee" laisserait une route atteindre le backend
# (contournement du verrou). Ce test aurait attrape le repli `@osd` non garde.
#
# Strategie : extraire le heredoc de la conf nginx du frontal depuis l'installateur, puis
# parcourir chaque bloc `location` (profondeur d'accolades) et verifier l'invariant.
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"

# Corps du heredoc : de la ligne 'cat >...sentinel-soc.conf <<EOF' jusqu'au 'EOF' suivant.
CONF=$(awk '
  /cat >\/etc\/nginx\/sites-available\/sentinel-soc\.conf <<EOF/ { grab=1; next }
  grab && /^EOF$/ { exit }
  grab { print }
' "$INSTALLER")
[[ -n "$CONF" ]] || { echo "FAIL: conf frontal introuvable dans l'installateur"; exit 1; }

# Parcours des blocs `location` et verification de l'invariant.
result=$(awk '
  function flush(block) {
    # Un bloc qui atteint le backend doit contenir la garde de verrouillage.
    if (block ~ /proxy_pass/ || block ~ /sentinel-osd-proxy\.conf/) {
      proxied++
      if (block ~ /LOCK_FLAG/) { guarded++ }
      else { printf "UNGUARDED: %s\n", name }
    }
  }
  {
    line=$0
    if (depth==0 && line ~ /^[[:space:]]*location /) {
      inblk=1; name=line; block=line
      o=gsub(/{/,"{",line); c=gsub(/}/,"}",line); depth=o-c
      if (depth<=0 && inblk) { flush(block); inblk=0; depth=0 }
      next
    }
    if (inblk) {
      block=block "\n" line
      o=gsub(/{/,"{",line); c=gsub(/}/,"}",line); depth+=o-c
      if (depth<=0) { flush(block); inblk=0; depth=0 }
    }
  }
  END { printf "proxied=%d guarded=%d\n", proxied, guarded }
' <<<"$CONF")

echo "$result"
unguarded=$(grep -c '^UNGUARDED:' <<<"$result" || true)
grep '^UNGUARDED:' <<<"$result" || true

pass=0; fail=0
# 1) Aucun proxy backend sans garde.
if [[ "$unguarded" -eq 0 ]]; then printf 'ok   : tout proxy backend porte la garde de verrouillage\n'; ((pass++)) || true
else printf 'FAIL : %s bloc(s) proxy sans garde de verrouillage\n' "$unguarded"; ((fail++)) || true; fi

# 2) Au moins les 4 proxys attendus (copilot, console, /, @osd) sont vus et gardes.
nums=$(grep -oE 'proxied=[0-9]+ guarded=[0-9]+' <<<"$result")
p=$(sed -E 's/.*proxied=([0-9]+).*/\1/' <<<"$nums"); g=$(sed -E 's/.*guarded=([0-9]+).*/\1/' <<<"$nums")
if [[ "$p" -ge 4 && "$p" == "$g" ]]; then printf 'ok   : %s proxys backend, %s gardes (tous)\n' "$p" "$g"; ((pass++)) || true
else printf 'FAIL : proxied=%s guarded=%s (attendu >=4 et egaux)\n' "$p" "$g"; ((fail++)) || true; fi

echo "----"
echo "lock-coverage : $pass reussis, $fail echoues"
[[ "$fail" -eq 0 ]]
