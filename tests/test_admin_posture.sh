#!/usr/bin/env bash
# Non-regression : le resume post-install expose la POSTURE ADMIN (ligne "Posture admin"),
# et la sous-commande 'firewall' permet de re-appliquer le pare-feu apres avoir restreint
# ADMIN_CIDR. La posture ADMIN_CIDR=any etait signalee a chaque install (WARN) mais absente
# du resume que l'operateur conserve.
#
# Strategie : extraire l'EXPRESSION reelle de la ligne "Posture admin" du resume et
# l'evaluer pour ADMIN_CIDR=any (ouverte) et une plage (restreinte) ; verifier aussi le
# cablage CLI 'firewall)' et l'entree d'aide.
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"

# Expression $(...) de la ligne "Posture admin" du resume.
EXPR=$(grep -F ' Posture admin     :' "$INSTALLER" | sed -E 's/^[^$]*(\$\(.*\))\s*$/\1/')
[[ -n "$EXPR" && "$EXPR" == \$\(* ]] || { echo "FAIL: expression 'Posture admin' introuvable"; exit 1; }

pass=0; fail=0
ok(){ printf 'ok   : %s\n' "$1"; ((pass++)) || true; }
ko(){ printf 'FAIL : %s\n' "$1"; ((fail++)) || true; }

eval_posture() { ADMIN_CIDR="$1" bash -c "echo \"$EXPR\""; }

out_any=$(eval_posture any)
grep -q "OUVERTE A TOUS" <<<"$out_any" && grep -q "ADMIN_CIDR=any" <<<"$out_any" \
  && ok "ADMIN_CIDR=any -> posture OUVERTE signalee" || ko "ADMIN_CIDR=any -> '$out_any'"

out_unset=$(bash -c "echo \"$EXPR\"")   # defaut (non defini) == any
grep -q "OUVERTE A TOUS" <<<"$out_unset" && ok "ADMIN_CIDR non defini -> OUVERTE (defaut any)" \
  || ko "ADMIN_CIDR non defini -> '$out_unset'"

out_cidr=$(eval_posture "203.0.113.0/24")
grep -q "restreinte a 203.0.113.0/24" <<<"$out_cidr" && ! grep -q "OUVERTE" <<<"$out_cidr" \
  && ok "ADMIN_CIDR=plage -> posture restreinte" || ko "ADMIN_CIDR=plage -> '$out_cidr'"

# Cablage CLI : sous-commande firewall + entree d'aide.
grep -qE '^\s*firewall\) FORCE=1; run_phases firewall ;;' "$INSTALLER" \
  && ok "sous-commande CLI 'firewall' cablee" || ko "sous-commande CLI 'firewall' absente"
grep -qE '^\s*firewall\s+reapplique le pare-feu' "$INSTALLER" \
  && ok "entree d'aide 'firewall' presente" || ko "entree d'aide 'firewall' absente"

echo "----"
echo "admin-posture : $pass reussis, $fail echoues"
[[ "$fail" -eq 0 ]]
