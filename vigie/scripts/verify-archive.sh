#!/usr/bin/env bash
# Vérifie une archive de relevé de conformité, CÔTÉ AUDITEUR, sans Vigie ni Node
# — uniquement openssl (+ pdftotext si présent). Prouve, SANS rejouer la
# génération, que les artefacts archivés sont cohérents entre eux et scellés par
# l'instance détentrice de la clé, et valide l'horodatage RFC 3161 si fourni.
#
# Portée honnête : ceci n'atteste PAS que l'empreinte reflète la posture VIVANTE
# du tenant (pour cela, ré-émettre un relevé et comparer les empreintes).
#
# Usage :
#   verify-archive.sh <dossier-archive> [--key <cle-de-sceau>] [--ca <tsa-ca.pem>]
# où <dossier-archive> contient releve.pdf, receipt.json et (option) releve.tsr.
set -euo pipefail

DIR="${1:-}"
KEY=""; CA=""
shift || true
while [ $# -gt 0 ]; do
  case "$1" in
    --key) KEY="${2:-}"; shift 2 ;;
    --ca)  CA="${2:-}";  shift 2 ;;
    *) echo "argument inconnu : $1" >&2; exit 2 ;;
  esac
done

if [ -z "$DIR" ] || [ ! -d "$DIR" ]; then
  echo "usage: verify-archive.sh <dossier-archive> [--key <cle>] [--ca <tsa-ca.pem>]" >&2
  exit 2
fi

PDF="$DIR/releve.pdf"; RECEIPT="$DIR/receipt.json"; TSR="$DIR/releve.tsr"
[ -f "$PDF" ]     || { echo "FAIL: releve.pdf absent dans $DIR" >&2; exit 1; }
[ -f "$RECEIPT" ] || { echo "FAIL: receipt.json absent dans $DIR" >&2; exit 1; }

fail=0
ok()   { echo "  [OK]   $1"; }
bad()  { echo "  [FAIL] $1"; fail=1; }
skip() { echo "  [SKIP] $1"; }

# Empreinte/sceau du reçu (JSON) — extraction sans dépendance (grep/sed simples).
json_str() { { grep -o "\"$1\"[[:space:]]*:[[:space:]]*\"[0-9a-fA-F]*\"" "$RECEIPT" || true; } | head -1 | sed 's/.*"\([0-9a-fA-F]*\)"$/\1/'; }
R_DIGEST="$(json_str digest)"
R_SEAL="$(json_str seal)"

# Texte du PDF : pdftotext si disponible, sinon lecture brute (flux non compressé).
PDF_TEXT=""
if command -v pdftotext >/dev/null 2>&1; then
  PDF_TEXT="$(pdftotext -layout "$PDF" - 2>/dev/null || true)"
fi
# Repli : flux PDF non compressé (généré par pdf.ts) → texte directement lisible.
if ! printf '%s' "$PDF_TEXT" | grep -q 'Empreinte (sha256)'; then
  PDF_TEXT="$(cat "$PDF")"
fi
hex_after() { { printf '%s' "$PDF_TEXT" | grep -o "$1[0-9a-f]*" || true; } | head -1 | sed "s/.*: //"; }
P_DIGEST="$(hex_after 'Empreinte (sha256) : ')"
P_SEAL="$(hex_after 'Sceau (hmac-sha256) : ')"

echo "Vérification de l'archive : $DIR"

# 1) Cohérence de l'empreinte entre le reçu et le PDF.
if [ -n "$R_DIGEST" ] && [ "$R_DIGEST" = "$P_DIGEST" ]; then
  ok "empreinte du reçu == empreinte du PDF ($R_DIGEST)"
else
  bad "empreinte incohérente (reçu=$R_DIGEST, PDF=$P_DIGEST)"
fi

# 2) Cohérence du sceau entre le reçu et le PDF.
if [ -z "$R_SEAL" ]; then
  skip "reçu non scellé (aucun sceau à comparer)"
elif [ "$R_SEAL" = "$P_SEAL" ]; then
  ok "sceau du reçu == sceau du PDF"
else
  bad "sceau incohérent entre reçu et PDF"
fi

# 3) Authenticité du sceau : HMAC-SHA256(empreinte, clé) == sceau (si clé fournie).
if [ -z "$KEY" ]; then
  skip "clé de sceau non fournie (--key) : origine non vérifiée"
elif [ -z "$R_SEAL" ]; then
  skip "reçu non scellé : rien à vérifier avec la clé"
else
  RECOMP="$(printf '%s' "$R_DIGEST" | openssl dgst -sha256 -hmac "$KEY" -r | sed 's/ .*//')"
  if [ "$RECOMP" = "$R_SEAL" ]; then
    ok "HMAC-SHA256(empreinte, clé) == sceau (origine attestée)"
  else
    bad "HMAC recalculé != sceau (clé erronée ou altération)"
  fi
fi

# 4) Horodatage RFC 3161 (si jeton présent et CA fournie).
if [ ! -f "$TSR" ]; then
  skip "aucun jeton d'horodatage (releve.tsr absent)"
elif [ -z "$CA" ]; then
  skip "jeton présent mais CA de la TSA non fournie (--ca) : date non vérifiée"
else
  if openssl ts -verify -digest "$R_DIGEST" -in "$TSR" -CAfile "$CA" >/dev/null 2>&1; then
    ok "jeton RFC 3161 valide pour l'empreinte (date attestée par la TSA)"
  else
    bad "jeton RFC 3161 invalide pour cette empreinte/CA"
  fi
fi

echo "--------------------------------"
if [ "$fail" -eq 0 ]; then
  echo "ARCHIVE VÉRIFIÉE : cohérente et scellée (dans la limite des contrôles exécutés)."
  exit 0
else
  echo "ARCHIVE REJETÉE : au moins un contrôle a échoué."
  exit 1
fi
