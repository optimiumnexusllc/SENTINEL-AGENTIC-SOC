#!/usr/bin/env bash
# Non-regression : les angles morts BAS T1098/T1136/T1531 (useradd/groupadd/userdel) sont
# couverts par des regles SENTINEL a niveau >= 8 (seuil des sondes). Le test lie les regles
# aux sondes : chaque motif de regle (<match>) doit apparaitre dans la ligne injectee par la
# sonde correspondante, sinon la detection casserait silencieusement.
#
# Strategie : extraire le heredoc des regles IA + les lignes de sondes depuis l'installateur,
# verifier la presence/niveau des regles, la correspondance regle<->sonde, et la bonne forme
# XML (plusieurs <group> sont valides pour Wazuh ; on enveloppe pour le parseur strict).
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"

RULES=$(awk '/cat >"\$OSSEC\/etc\/rules\/sentinel_ai_rules.xml" <<EOF/{g=1;next} g&&/^EOF$/{exit} g{print}' "$INSTALLER" \
        | sed 's/${BRAND_NAME}/SENTINEL/g; s/\\\$/$/g')
[[ -n "$RULES" ]] || { echo "FAIL: regles sentinel_ai introuvables"; exit 1; }

pass=0; fail=0
ok(){ printf 'ok   : %s\n' "$1"; ((pass++)) || true; }
ko(){ printf 'FAIL : %s\n' "$1"; ((fail++)) || true; }

# 1) XML bien forme (enveloppe : Wazuh autorise plusieurs <group>).
if { echo '<root>'; printf '%s\n' "$RULES"; echo '</root>'; } | python3 -c 'import sys,xml.dom.minidom; xml.dom.minidom.parseString(sys.stdin.read())' 2>/dev/null; then
  ok "regles bien formees (XML)"
else ko "regles mal formees (XML)"; fi

# 2) Les trois regles de compte existent a niveau >= 8 avec le bon program_name/motif.
check_rule() {
  local id="$1" prog="$2" match="$3"
  local block; block=$(awk -v id="$id" '$0 ~ "<rule id=\""id"\"" {p=1} p{print} p&&/<\/rule>/{exit}' <<<"$RULES")
  local lvl; lvl=$(sed -nE 's/.*<rule id="'"$id"'" level="([0-9]+)".*/\1/p' <<<"$block")
  if [[ -n "$lvl" && "$lvl" -ge 8 ]] && grep -q "<program_name>$prog</program_name>" <<<"$block" \
     && grep -qF "<match>$match</match>" <<<"$block"; then
    ok "regle $id : $prog / '$match' (niveau $lvl >= 8)"
  else ko "regle $id : $prog / '$match' (niveau '$lvl')"; fi
}
check_rule 100910 useradd  "new user:"
check_rule 100911 groupadd "new group:"
check_rule 100912 userdel  "delete user"

# 3) Correspondance regle <-> sonde : le motif de la regle apparait dans la ligne injectee
#    par la sonde (sinon la detection ne declencherait pas).
PROBES=$(awk '/def build_probes\(/{g=1} g{print} g&&/^    \]$/{exit}' "$INSTALLER")
probe_has() {
  local desc="$1" needle="$2"
  if grep -qF "$needle" <<<"$PROBES"; then ok "sonde contient '$needle' ($desc)"; else ko "sonde sans '$needle' ($desc)"; fi
}
probe_has "T1098/useradd" 'useradd[3301]: new user:'
probe_has "T1136/groupadd" 'groupadd[3302]: new group:'
probe_has "T1531/userdel" "userdel[3303]: delete user"

echo "----"
echo "account-rules : $pass reussis, $fail echoues"
[[ "$fail" -eq 0 ]]
