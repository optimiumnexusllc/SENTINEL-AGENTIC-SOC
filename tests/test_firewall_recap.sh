#!/usr/bin/env bash
# Non-regression : 'sentinel-soc firewall' (phase_firewall) affiche un recapitulatif
# HONNETE de la surface effective — chaque port avec sa source et sa posture — pour que
# l'operateur voie ce qui a ete reellement ouvert, pas seulement "N regles".
#
# Strategie : extraire _fw_posture + _firewall_recap de l'installateur, les executer avec
# differentes valeurs de CIDR, et verifier que les 6 ports sont rendus avec la bonne posture.
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"

# Extraction des deux fonctions (de la ligne '_fw_posture()' a la fin de '_firewall_recap').
SNIPPET=$(awk '/^_fw_posture\(\) \{/{f=1} f{print} f&&/^_firewall_recap\(\) \{/{g=1} g&&/^\}/{exit}' "$INSTALLER")
[[ "$SNIPPET" == *"_firewall_recap()"* && "$SNIPPET" == *"_fw_posture()"* ]] \
  || { echo "FAIL: extraction des fonctions firewall impossible"; exit 1; }

pass=0; fail=0
ok(){ printf 'ok   : %s\n' "$1"; ((pass++)) || true; }
ko(){ printf 'FAIL : %s\n' "$1"; ((fail++)) || true; }

recap() { # recap <ADMIN_CIDR> <USER_CIDR> <AGENT_CIDR>
  ADMIN_CIDR="$1" USER_CIDR="$2" AGENT_CIDR="$3" bash -c "$SNIPPET"$'\n_firewall_recap'
}

# Cas 1 : admin ouvert (any), user/agent ouverts -> 22 et 55000 signales ouverts a tous.
out=$(recap any any any)
grep -qE '^\s*22/tcp\s+SSH admin\s+\[!\] ouvert a tous' <<<"$out" \
  && ok "admin=any : 22/tcp ouvert a tous" || ko "22/tcp any -> $(grep 22/tcp <<<"$out")"
grep -qE '^\s*55000/tcp\s+API manager\s+\[!\] ouvert a tous' <<<"$out" \
  && ok "admin=any : 55000/tcp ouvert a tous" || ko "55000/tcp any -> $(grep 55000/tcp <<<"$out")"

# Cas 2 : admin restreint -> 22 et 55000 montrent la plage ; user reste ouvert.
out=$(recap "10.0.0.0/8" any "192.168.0.0/16")
grep -qE '22/tcp\s+SSH admin\s+restreint \(10\.0\.0\.0/8\)' <<<"$out" \
  && ok "admin=plage : 22/tcp restreint a la plage" || ko "22/tcp plage -> $(grep 22/tcp <<<"$out")"
grep -qE '55000/tcp\s+API manager\s+restreint \(10\.0\.0\.0/8\)' <<<"$out" \
  && ok "admin=plage : 55000/tcp restreint a la plage" || ko "55000/tcp plage"
grep -qE '443/tcp\s+Console web\s+\[!\] ouvert a tous' <<<"$out" \
  && ok "user=any : 443/tcp ouvert a tous" || ko "443/tcp any"
grep -qE '1514/tcp\s+Agents evenements\s+restreint \(192\.168\.0\.0/16\)' <<<"$out" \
  && ok "agent=plage : 1514/tcp restreint a la plage" || ko "1514/tcp plage"

# Cas 3 : les 6 ports sont toujours presents.
out=$(recap any any any)
missing=0
for p in 22/tcp 55000/tcp 443/tcp 80/tcp 1514/tcp 1515/tcp; do
  grep -q "$p" <<<"$out" || { missing=1; echo "  port absent: $p"; }
done
[[ "$missing" -eq 0 ]] && ok "les 6 ports sont rendus" || ko "ports manquants dans le recap"

# Cablage : phase_firewall appelle bien _firewall_recap apres activation.
grep -qE 'ufw --force enable[^\n]*' "$INSTALLER" && \
  awk '/^phase_firewall\(\) \{/{f=1} f&&/_firewall_recap/{print "found"; exit}' "$INSTALLER" | grep -q found \
  && ok "phase_firewall appelle _firewall_recap" || ko "phase_firewall n'appelle pas _firewall_recap"

echo "----"
echo "firewall-recap : $pass reussis, $fail echoues"
[[ "$fail" -eq 0 ]]
