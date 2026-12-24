#!/usr/bin/env bash
# Vérification EN LOT d'un export du coffre WORM, côté auditeur. Parcourt une
# racine contenant plusieurs dossiers d'archives (relevés et/ou snapshots de
# posture, mêlés), vérifie chacun avec verify-archive.sh, et produit un RAPPORT
# D'AUDIT récapitulatif (type, verdict, empreinte, date, dossier) + des totaux.
# Sort en échec (code != 0) si au moindre archive est rejetée.
#
# Usage :
#   verify-archive-batch.sh <racine> [--key <cle>] [--ca <tsa-ca.pem>] [--csv <fichier>]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
VERIFY="$SCRIPT_DIR/verify-archive.sh"

ROOT="${1:-}"
KEY=""; CA=""; CSV=""; KEYRING=""
shift || true
while [ $# -gt 0 ]; do
  case "$1" in
    --key) KEY="${2:-}"; shift 2 ;;
    --keyring) KEYRING="${2:-}"; shift 2 ;;
    --ca)  CA="${2:-}";  shift 2 ;;
    --csv) CSV="${2:-}"; shift 2 ;;
    *) echo "argument inconnu : $1" >&2; exit 2 ;;
  esac
done

if [ -z "$ROOT" ] || [ ! -d "$ROOT" ]; then
  echo "usage: verify-archive-batch.sh <racine> [--key <cle>] [--ca <tsa-ca.pem>] [--csv <fichier>]" >&2
  exit 2
fi
[ -x "$VERIFY" ] || [ -f "$VERIFY" ] || { echo "FAIL: verify-archive.sh introuvable ($VERIFY)" >&2; exit 2; }

# Dossiers d'archives = ceux qui contiennent un marqueur (snapshot.json ou receipt.json).
DIRS="$(find "$ROOT" -type f \( -name snapshot.json -o -name receipt.json \) -printf '%h\n' | sort -u)"
if [ -z "$DIRS" ]; then
  echo "Aucune archive trouvée sous $ROOT (ni snapshot.json ni receipt.json)." >&2
  exit 2
fi

# Extrait une valeur de chaîne JSON (clé $2) du fichier $1.
json_val() { { grep -o "\"$2\"[[:space:]]*:[[:space:]]*\"[^\"]*\"" "$1" || true; } | head -1 | sed 's/.*:[[:space:]]*"\(.*\)"$/\1/'; }

total=0; passed=0; failed=0

# Pré-contrôle d'INTÉGRITÉ DU TRANSPORT (défense en profondeur) : si l'export
# porte un MANIFEST.sha256, vérifier qu'aucun fichier n'est altéré ni manquant
# AVANT la vérification cryptographique. Un échec rejette tout le lot.
if [ -f "$ROOT/MANIFEST.sha256" ]; then
  if ( cd "$ROOT" && sha256sum -c --quiet MANIFEST.sha256 ) >/dev/null 2>&1; then
    echo "Intégrité du transport : OK (MANIFEST.sha256 — aucun fichier altéré ni manquant)"
  else
    echo "Intégrité du transport : ÉCHEC (MANIFEST.sha256 — fichier altéré ou manquant)"
    echo "LOT REJETÉ : manifeste d'intégrité non concluant."
    exit 1
  fi
else
  echo "Intégrité du transport : pas de MANIFEST.sha256 (contrôle ignoré)"
fi

[ -n "$CSV" ] && echo "type,verdict,digest,date,dossier" > "$CSV"

printf '%-9s  %-9s  %-14s  %-26s  %s\n' "TYPE" "VERDICT" "EMPREINTE" "DATE" "DOSSIER"
printf '%s\n' "-------------------------------------------------------------------------------------------"

while IFS= read -r d; do
  [ -n "$d" ] || continue
  total=$((total + 1))
  if [ -f "$d/snapshot.json" ]; then
    kind="snapshot"; meta="$d/snapshot.json"; date="$(json_val "$meta" generated_at)"
  else
    kind="releve"; meta="$d/receipt.json"; date="$(json_val "$meta" emitted_at)"
  fi
  digest="$(json_val "$meta" digest)"; [ -n "$digest" ] || digest="$( { grep -o '"digest"[[:space:]]*:[[:space:]]*"[0-9a-f]*"' "$meta" || true; } | head -1 | sed 's/.*"\([0-9a-f]*\)"$/\1/')"
  short="${digest:0:12}"

  # Vérification unitaire (sortie détaillée masquée ; seul le code compte ici).
  args=("$d"); [ -n "$KEY" ] && args+=(--key "$KEY"); [ -n "$KEYRING" ] && args+=(--keyring "$KEYRING"); [ -n "$CA" ] && args+=(--ca "$CA")
  if bash "$VERIFY" "${args[@]}" >/dev/null 2>&1; then
    verdict="VERIFIEE"; passed=$((passed + 1))
  else
    verdict="REJETEE"; failed=$((failed + 1))
  fi

  printf '%-9s  %-9s  %-14s  %-26s  %s\n' "$kind" "$verdict" "$short" "${date:-?}" "$d"
  [ -n "$CSV" ] && echo "$kind,$verdict,$digest,$date,$d" >> "$CSV"
done <<EOF
$DIRS
EOF

echo "-------------------------------------------------------------------------------------------"
echo "Total : $total archive(s) · vérifiées : $passed · rejetées : $failed"
[ -n "$CSV" ] && echo "Rapport CSV : $CSV"

if [ "$failed" -gt 0 ]; then
  echo "LOT REJETÉ : au moins une archive a échoué."
  exit 1
fi
echo "LOT VÉRIFIÉ : toutes les archives sont cohérentes et scellées (dans la limite des contrôles exécutés)."
exit 0
