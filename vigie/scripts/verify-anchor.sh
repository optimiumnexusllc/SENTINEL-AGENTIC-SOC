#!/usr/bin/env bash
# Vérifie une ANCRE du registre d'exports, CÔTÉ AUDITEUR, sans Vigie ni Node —
# uniquement openssl. À partir de la réponse sauvegardée de /export-log/head
# (head.json) : confirme le sceau HMAC de la tête (si la clé est fournie) et
# valide que le jeton RFC 3161 horodate bien ce head_hash (si une CA est fournie).
# Permet de confirmer une ancre PASSÉE indépendamment de Vigie.
#
# Usage :
#   verify-anchor.sh <head.json> [--tsr <fichier.tsr>] [--key <cle>] [--ca <tsa-ca.pem>]
# Le jeton d'horodatage est pris dans --tsr, sinon décodé du champ base64
# timestamp_token de head.json.
set -euo pipefail

HEAD="${1:-}"
TSR=""; KEY=""; CA=""
shift || true
while [ $# -gt 0 ]; do
  case "$1" in
    --tsr) TSR="${2:-}"; shift 2 ;;
    --key) KEY="${2:-}"; shift 2 ;;
    --ca)  CA="${2:-}";  shift 2 ;;
    *) echo "argument inconnu : $1" >&2; exit 2 ;;
  esac
done

if [ -z "$HEAD" ] || [ ! -f "$HEAD" ]; then
  echo "usage: verify-anchor.sh <head.json> [--tsr <f.tsr>] [--key <cle>] [--ca <tsa-ca.pem>]" >&2
  exit 2
fi

fail=0
ok()   { echo "  [OK]   $1"; }
bad()  { echo "  [FAIL] $1"; fail=1; }
skip() { echo "  [SKIP] $1"; }

# Extrait une valeur de chaîne JSON (clé $2) du fichier $1 (sans dépendance).
json_str() { { grep -o "\"$2\"[[:space:]]*:[[:space:]]*\"[^\"]*\"" "$1" || true; } | head -1 | sed 's/.*:[[:space:]]*"\(.*\)"$/\1/'; }

HEAD_HASH="$(json_str "$HEAD" head_hash)"
SEAL="$(json_str "$HEAD" seal)"
TOKEN_B64="$(json_str "$HEAD" timestamp_token)"

echo "Vérification de l'ancre : $HEAD"
if [ -z "$HEAD_HASH" ]; then
  bad "head_hash absent (ancre vide ou fichier invalide)"
  echo "--------------------------------"; echo "ANCRE REJETÉE."; exit 1
fi
ok "head_hash présent ($HEAD_HASH)"

# 1) Sceau de la tête : HMAC-SHA256(head_hash, clé) == seal (si clé fournie).
if [ -z "$KEY" ]; then
  skip "clé non fournie (--key) : sceau de la tête non vérifié"
elif [ -z "$SEAL" ]; then
  skip "tête non scellée (seal absent)"
else
  RECOMP="$(printf '%s' "$HEAD_HASH" | openssl dgst -sha256 -hmac "$KEY" -r | sed 's/ .*//')"
  if [ "$RECOMP" = "$SEAL" ]; then
    ok "HMAC-SHA256(head_hash, clé) == seal (tête authentique)"
  else
    bad "HMAC recalculé != seal (clé erronée ou tête altérée)"
  fi
fi

# 2) Source du jeton d'horodatage : --tsr, sinon décodage base64 du champ embarqué.
TMP_TSR=""
if [ -z "$TSR" ] && [ -n "$TOKEN_B64" ]; then
  TMP_TSR="$(mktemp)"
  printf '%s' "$TOKEN_B64" | openssl base64 -d -A > "$TMP_TSR" 2>/dev/null || true
  TSR="$TMP_TSR"
fi

# 3) Horodatage RFC 3161 : le jeton atteste-t-il ce head_hash à une date ?
if [ -z "$TSR" ] || [ ! -s "$TSR" ]; then
  skip "aucun jeton d'horodatage (ni --tsr, ni timestamp_token) : date non vérifiée"
elif [ -z "$CA" ]; then
  skip "jeton présent mais CA de la TSA non fournie (--ca) : date non vérifiée"
else
  if openssl ts -verify -digest "$HEAD_HASH" -in "$TSR" -CAfile "$CA" >/dev/null 2>&1; then
    ok "jeton RFC 3161 valide pour head_hash (tête attestée par la TSA à sa date)"
  else
    bad "jeton RFC 3161 invalide pour ce head_hash/CA"
  fi
fi
[ -n "$TMP_TSR" ] && rm -f "$TMP_TSR"

echo "--------------------------------"
if [ "$fail" -eq 0 ]; then
  echo "ANCRE VÉRIFIÉE : tête cohérente (dans la limite des contrôles exécutés)."
  exit 0
else
  echo "ANCRE REJETÉE : au moins un contrôle a échoué."
  exit 1
fi
