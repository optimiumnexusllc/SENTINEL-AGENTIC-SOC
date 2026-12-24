#!/usr/bin/env bash
# Vérifie la COUVERTURE TEMPORELLE des ancrages, CÔTÉ AUDITEUR, sans Vigie ni jq —
# uniquement des outils POSIX (grep/sed/date). À partir de l'export sauvegardé de
# /v1/platform/compliance/export-log/anchors (anchors.json, tableau), confirme :
#   1. qu'il existe au moins un ancrage RÉUSSI (archived=true) ;
#   2. qu'aucun TROU entre deux ancrages réussis consécutifs ne dépasse --max-gap-hours ;
#   3. que le dernier ancrage réussi n'est pas plus vieux que --max-gap-hours (fraîcheur) ;
#   4. (option --strict) que chaque ancrage réussi est scellé ET horodaté.
# Complément « couverture » de verify-anchor.sh (qui valide UNE ancre).
#
# Usage :
#   verify-anchor-coverage.sh <anchors.json> [--max-gap-hours N] [--strict] [--now EPOCH]
set -euo pipefail

SRC="${1:-}"
MAX_GAP_HOURS=48
STRICT=0
NOW="$(date -u +%s)"
shift || true
while [ $# -gt 0 ]; do
  case "$1" in
    --max-gap-hours) MAX_GAP_HOURS="${2:-}"; shift 2 ;;
    --strict) STRICT=1; shift ;;
    --now) NOW="${2:-}"; shift 2 ;; # pour les tests (horloge figée)
    *) echo "argument inconnu : $1" >&2; exit 2 ;;
  esac
done

if [ -z "$SRC" ] || [ ! -f "$SRC" ]; then
  echo "usage: verify-anchor-coverage.sh <anchors.json> [--max-gap-hours N] [--strict] [--now EPOCH]" >&2
  exit 2
fi

MAX_GAP_SECONDS=$((MAX_GAP_HOURS * 3600))

# Vrai si le champ booléen <name> de l'enregistrement JSON vaut exactement true.
# (Un glob *true* attraperait un autre champ booléen de la même ligne.)
field_true() { printf '%s' "$1" | grep -qE "\"$2\"[[:space:]]*:[[:space:]]*true"; }

# Découpe le tableau JSON en un enregistrement par ligne (sans jq) : on met tout
# sur une ligne, on coupe aux frontières d'objets, et on retire crochets/espaces.
records="$(tr -d '\n' < "$SRC" | sed 's/},[[:space:]]*{/}\n{/g; s/^[[:space:]]*\[//; s/\][[:space:]]*$//')"

epochs_file="$(mktemp)"
trap 'rm -f "$epochs_file"' EXIT
total=0; archived=0; strict_fail=0

while IFS= read -r rec; do
  [ -n "$rec" ] || continue
  case "$rec" in *'"head_hash"'*) : ;; *) continue ;; esac
  total=$((total + 1))
  field_true "$rec" archived || continue
  archived=$((archived + 1))
  at="$(printf '%s' "$rec" | grep -oE '"at"[[:space:]]*:[[:space:]]*"[^"]*"' | head -1 | sed 's/.*:[[:space:]]*"\(.*\)"$/\1/')"
  if [ -z "$at" ]; then echo "FAIL: entrée archivée sans champ 'at'" >&2; exit 1; fi
  ep="$(date -u -d "$at" +%s 2>/dev/null || true)"
  if [ -z "$ep" ]; then echo "FAIL: horodatage illisible : $at" >&2; exit 1; fi
  echo "$ep" >> "$epochs_file"
  if [ "$STRICT" = 1 ]; then
    field_true "$rec" signed || { echo "  [strict] ancrage non scellé : $at" >&2; strict_fail=1; }
    field_true "$rec" timestamped || { echo "  [strict] ancrage non horodaté : $at" >&2; strict_fail=1; }
  fi
done <<EOF
$records
EOF

echo "ancrages : $total total, $archived réussis (archived=true) ; trou max toléré ${MAX_GAP_HOURS} h"

if [ "$archived" -eq 0 ]; then
  echo "COUVERTURE REJETÉE : aucun ancrage réussi" >&2
  exit 1
fi

# Trie les epochs et calcule le plus grand trou entre ancrages consécutifs,
# puis la fraîcheur (NOW - dernier ancrage).
sorted="$(sort -n "$epochs_file")"
prev=""; max_gap=0; first=""; last=""
while IFS= read -r ep; do
  [ -n "$ep" ] || continue
  [ -z "$first" ] && first="$ep"
  if [ -n "$prev" ]; then
    gap=$((ep - prev))
    [ "$gap" -gt "$max_gap" ] && max_gap="$gap"
  fi
  prev="$ep"; last="$ep"
done <<EOF
$sorted
EOF

freshness=$((NOW - last))
echo "trou max entre ancrages : $((max_gap / 3600)) h ; fraîcheur (depuis le dernier) : $((freshness / 3600)) h"

status=0
if [ "$max_gap" -gt "$MAX_GAP_SECONDS" ]; then
  echo "  trou entre deux ancrages > ${MAX_GAP_HOURS} h" >&2; status=1
fi
if [ "$freshness" -gt "$MAX_GAP_SECONDS" ]; then
  echo "  dernier ancrage trop ancien (> ${MAX_GAP_HOURS} h)" >&2; status=1
fi
if [ "$STRICT" = 1 ] && [ "$strict_fail" = 1 ]; then
  echo "  [strict] au moins un ancrage n'est pas scellé/horodaté" >&2; status=1
fi

if [ "$status" -eq 0 ]; then
  echo "COUVERTURE VÉRIFIÉE : ancrage régulier et frais"
else
  echo "COUVERTURE REJETÉE" >&2
fi
exit "$status"
