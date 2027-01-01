#!/usr/bin/env bash
# Non-regression : commande 'sentinel-soc coverage' (posture de detection-engineering).
# - garde : pack de contenu absent -> die avec un message d'aide (pas d'execution aveugle).
# - present : invoque python3 sur sentinel_detections.py avec 'coverage --human' et relaie
#   la sortie telle quelle (le calcul deterministe vit dans le pack Python, teste a part).
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"

# Extraction de cmd_coverage (du commentaire d'entete jusqu'a sa premiere accolade fermante).
SNIPPET=$(awk '/^# Posture de detection-engineering/{f=1} f{print} f&&/^cmd_coverage\(\) \{/{g=1} g&&/^}/{exit}' "$INSTALLER")
[[ "$SNIPPET" == *"cmd_coverage()"* ]] || { echo "FAIL: extraction impossible"; exit 1; }

pass=0; fail=0
ok(){ printf 'ok   : %s\n' "$1"; ((pass++)) || true; }
ko(){ printf 'FAIL : %s\n' "$1"; ((fail++)) || true; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# --- garde : pack absent -> die ---
set +e
out=$(SENTINEL_ROOT="$WORK/absent" SN="$SNIPPET" bash -c '
  die(){ echo "DIE: $*"; exit 1; }
  eval "$SN"; cmd_coverage' 2>&1)
rc=$?
set -e
[[ $rc -ne 0 && "$out" == *"pack de contenu absent"* ]] \
  && ok "pack absent -> die avec message d'aide" || ko "garde pack absent -> rc=$rc out=$out"

# --- present : invoque python3 avec le bon script et les bons args, relaie la sortie ---
mkdir -p "$WORK/root/content"
: > "$WORK/root/content/sentinel_detections.py"
ARGLOG="$WORK/args.txt"
set +e
out=$(SENTINEL_ROOT="$WORK/root" ARGLOG="$ARGLOG" SN="$SNIPPET" bash -c '
  die(){ echo "DIE: $*"; exit 1; }
  # mock python3 : journalise ses arguments, emet une sortie de couverture canonique
  python3(){ printf "%s\n" "$*" >>"$ARGLOG"; printf "Posture de detection-engineering (ATT&CK)\n  Techniques au catalogue  : 74\n"; }
  eval "$SN"; cmd_coverage')
rc=$?
set -e
args=$(cat "$ARGLOG" 2>/dev/null || true)
[[ $rc -eq 0 ]] && ok "present -> succes" || ko "present -> rc=$rc"
[[ "$args" == *"content/sentinel_detections.py coverage --human"* ]] \
  && ok "invoque sentinel_detections.py coverage --human" || ko "args python3 -> $args"
[[ "$out" == *"Posture de detection-engineering"* && "$out" == *"74"* ]] \
  && ok "relaie la sortie du pack" || ko "sortie -> $out"

echo "----"
printf 'coverage-cmd : %d ok, %d fail\n' "$pass" "$fail"
[[ $fail -eq 0 ]]
