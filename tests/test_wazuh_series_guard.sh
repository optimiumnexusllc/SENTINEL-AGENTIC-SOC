#!/usr/bin/env bash
# Test unitaire de _version_major (coeur de la garde de serie majeure Wazuh).
# Garantit qu'un socle Wazuh 5.x est detecte comme serie differente de 4.x, donc
# que le preflight refusera d'appliquer l'integration 4.14 sur une 5.0 cassante.
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"
# _version_major tient sur une seule ligne ; _series_guard_verdict est un bloc.
FN=$(grep -E '^_version_major\(\) \{' "$INSTALLER")
FN_VERDICT=$(sed -n '/^_series_guard_verdict() {/,/^}/p' "$INSTALLER")
[[ -n "$FN" ]] || { echo "FAIL: _version_major introuvable"; exit 1; }
[[ -n "$FN_VERDICT" ]] || { echo "FAIL: _series_guard_verdict introuvable"; exit 1; }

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

# --- _series_guard_verdict : garde sur les 3 paquets coeur (mgr/idx/dash) ------
# verdict <motif attendu> <want> <mgr> <idx> <dsh>
verdict() {
  local want_msg="$1" want="$2" mgr="$3" idx="$4" dsh="$5" out
  out=$(bash -c '
    set -Eeuo pipefail
    '"$FN"'
    '"$FN_VERDICT"'
    _series_guard_verdict "'"$want"'" "'"$mgr"'" "'"$idx"'" "'"$dsh"'"
  ' 2>&1) || out="<erreur>"
  if grep -qE "$want_msg" <<<"$out"; then
    printf 'ok   : verdict /%s/ -> "%s"\n' "$want_msg" "$out"; ((pass++)) || true
  else
    printf 'FAIL : verdict attendu /%s/ obtenu "%s"\n' "$want_msg" "$out"; ((fail++)) || true
  fi
}

verdict '^OK$'               4 "" "" ""                              # install neuve
verdict '^OK$'               4 "4.14.12-1" "4.14.12-1" "4.14.12-1"  # tout 4.14 -> OK
verdict 'serie 5\.x'         4 "5.0.0" "5.0.0" "5.0.0"              # tout 5.0 -> refus
verdict 'MIXTE'              4 "4.14.12-1" "5.0.0" "4.14.12-1"      # indexeur monte seul
verdict 'MIXTE'              4 "5.0.0" "" "4.14.12-1"               # partiel (dashboard absent)
verdict 'serie 5\.x'         4 "5.0.0" "" ""                        # manager seul en 5.x
verdict '^OK$'               4 "4.14.12-1" "" ""                    # manager seul en 4.x -> OK

echo "----"
echo "wazuh-series-guard : $pass réussis, $fail échoués"
[[ "$fail" -eq 0 ]]
