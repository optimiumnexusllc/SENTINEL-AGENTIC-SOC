#!/usr/bin/env bash
# Test unitaire de _version_major (coeur de la garde de serie majeure Wazuh).
# Garantit qu'un socle Wazuh 5.x est detecte comme serie differente de 4.x, donc
# que le preflight refusera d'appliquer l'integration 4.14 sur une 5.0 cassante.
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"
# _version_major tient sur une seule ligne : on l'extrait directement.
FN=$(grep -E '^_version_major\(\) \{' "$INSTALLER")
[[ -n "$FN" ]] || { echo "FAIL: _version_major introuvable"; exit 1; }

pass=0; fail=0
maj() {
  local want="$1" in="$2" out
  out=$(bash -c '
    set -Eeuo pipefail
    '"$FN"'
    _version_major "'"$in"'"
  ' 2>&1) || out="<erreur>"
  if [[ "$out" == "$want" ]]; then
    printf 'ok   : _version_major "%s" -> "%s"\n' "$in" "$want"; ((pass++)) || true
  else
    printf 'FAIL : _version_major "%s" attendu "%s" obtenu "%s"\n' "$in" "$want" "$out"; ((fail++)) || true
  fi
}

maj 4 "4.14.12-1"     # paquet Debian reel (serie ciblee)
maj 5 "5.0.0"         # Wazuh 5.0 (serie differente -> garde doit refuser)
maj 4 "4.14"          # WAZUH_SERIES tel que configure
maj 4 "4"             # majeur seul
maj 10 "10.2.3"       # multi-chiffres (pas de troncature a 1)
maj "" ""             # vide -> vide (pas d'erreur)
maj "" "x.y"          # non numerique -> vide

# Decision de la garde : meme majeur = OK, majeur different = refus.
decide() {
  local want="$1" series="$2" inst="$3" verdict
  verdict=$(bash -c '
    set -Eeuo pipefail
    '"$FN"'
    wm=$(_version_major "'"$series"'"); im=$(_version_major "'"$inst"'")
    [[ "$im" == "$wm" ]] && echo OK || echo REFUS
  ' 2>&1) || verdict="<erreur>"
  if [[ "$verdict" == "$want" ]]; then
    printf 'ok   : serie %s vs installe %s -> %s\n' "$series" "$inst" "$want"; ((pass++)) || true
  else
    printf 'FAIL : serie %s vs installe %s attendu %s obtenu %s\n' "$series" "$inst" "$want" "$verdict"; ((fail++)) || true
  fi
}

decide OK    4.14 4.14.12-1   # socle actuel -> install continue
decide REFUS 4.14 5.0.0       # socle 5.0 -> preflight refuse (garde-fou)

echo "----"
echo "wazuh-series-guard : $pass réussis, $fail échoués"
[[ "$fail" -eq 0 ]]
