#!/usr/bin/env bash
# Non-regression : detection de derive pare-feu (modele conf <-> etat REEL d'UFW).
# _firewall_drift doit signaler toute regle residuelle (port ouvert hors modele) et tout
# port du modele absent d'UFW, rester silencieux (= conforme) sinon, et degrader proprement
# quand UFW est inactif. La couture _ufw_status_raw fournit un etat UFW simule.
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"

# Extraction de _ufw_status_raw + _firewall_drift (du debut de _ufw_status_raw jusqu'a
# l'accolade fermante de _firewall_drift, reperee apres le marqueur 'conforme au modele').
SNIPPET=$(awk '/^_ufw_status_raw\(\) \{/{f=1} f{print} f&&/etat effectif conforme au modele/{tail=1} tail&&/^}/{exit}' "$INSTALLER")
[[ "$SNIPPET" == *"_firewall_drift()"* && "$SNIPPET" == *"_ufw_status_raw()"* ]] \
  || { echo "FAIL: extraction impossible"; exit 1; }

pass=0; fail=0
ok(){ printf 'ok   : %s\n' "$1"; ((pass++)) || true; }
ko(){ printf 'FAIL : %s\n' "$1"; ((fail++)) || true; }

# Harnais : definit une fonction ufw (pour que 'command -v ufw' reussisse), surcharge
# _ufw_status_raw avec le texte simule, execute _firewall_drift. Le snippet passe par une
# variable d'environnement puis eval, pour qu'aucune de ses variables ne soit expansee par
# le shell parent.
drift() {
  MOCK="$1" SN="$SNIPPET" bash -c '
    eval "$SN"
    _ufw_status_raw(){ printf "%s\n" "$MOCK"; }
    ufw(){ :; }
    _firewall_drift
  ' 2>/dev/null
}

ACTIVE_OK='Status: active

To                         Action      From
--                         ------      ----
22/tcp                     ALLOW       203.0.113.0/24
55000/tcp                  ALLOW       203.0.113.0/24
443/tcp                    ALLOW       Anywhere
80/tcp                     ALLOW       Anywhere
1514/tcp                   ALLOW       10.0.0.0/8
1515/tcp                   ALLOW       10.0.0.0/8'

ACTIVE_EXTRA="$ACTIVE_OK
8080/tcp                   ALLOW       Anywhere"

ACTIVE_MISSING='Status: active

To                         Action      From
--                         ------      ----
22/tcp                     ALLOW       203.0.113.0/24
55000/tcp                  ALLOW       203.0.113.0/24
443/tcp                    ALLOW       Anywhere
80/tcp                     ALLOW       Anywhere'

INACTIVE='Status: inactive'

out=$(drift "$ACTIVE_OK")
grep -q 'aucune' <<<"$out" && ! grep -q 'Derive : ' <<<"$out" \
  && ok "etat conforme -> aucune derive" || ko "conforme -> $out"

out=$(drift "$ACTIVE_EXTRA")
grep -qE 'HORS modele :.*\b8080\b' <<<"$out" \
  && ok "regle residuelle 8080 -> signalee hors modele" || ko "extra -> $out"

out=$(drift "$ACTIVE_MISSING")
grep -qE "ABSENTS d'UFW :.*1514" <<<"$out" && grep -qE "ABSENTS d'UFW :.*1515" <<<"$out" \
  && ok "ports modele absents (1514/1515) -> signales" || ko "missing -> $out"

out=$(drift "$INACTIVE")
grep -q 'UFW inactif' <<<"$out" \
  && ok "UFW inactif -> degradation honnete" || ko "inactif -> $out"

# Cablage : phase_firewall appelle _firewall_drift.
awk '/^phase_firewall\(\) \{/{f=1} f&&/_firewall_drift/{print "found"; exit}' "$INSTALLER" | grep -q found \
  && ok "phase_firewall appelle _firewall_drift" || ko "cablage phase_firewall manquant"

echo "----"
echo "firewall-drift : $pass reussis, $fail echoues"
[[ "$fail" -eq 0 ]]
