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
#   verify-archive.sh <dossier-archive> [--key <cle>] [--keyring <f>] [--ca <tsa-ca.pem>]
# où <dossier-archive> contient releve.pdf, receipt.json et (option) releve.tsr.
#
# Rotation de clé : les artefacts portent un key_id (empreinte de la clé). Avec
# --keyring <fichier> (lignes « key_id:cle »), la bonne clé est choisie par
# empreinte — une archive ancienne reste vérifiable après rotation.
set -euo pipefail

DIR="${1:-}"
KEY=""; CA=""; KEYRING=""
shift || true
while [ $# -gt 0 ]; do
  case "$1" in
    --key) KEY="${2:-}"; shift 2 ;;
    --keyring) KEYRING="${2:-}"; shift 2 ;;
    --ca)  CA="${2:-}";  shift 2 ;;
    *) echo "argument inconnu : $1" >&2; exit 2 ;;
  esac
done

if [ -z "$DIR" ] || [ ! -d "$DIR" ]; then
  echo "usage: verify-archive.sh <dossier-archive> [--key <cle>] [--ca <tsa-ca.pem>]" >&2
  exit 2
fi

fail=0
ok()   { echo "  [OK]   $1"; }
bad()  { echo "  [FAIL] $1"; fail=1; }
skip() { echo "  [SKIP] $1"; }

# Extrait une valeur hex de clé $2 dans le fichier JSON $1 (sans dépendance).
json_str() { { grep -o "\"$2\"[[:space:]]*:[[:space:]]*\"[0-9a-fA-F]*\"" "$1" || true; } | head -1 | sed 's/.*"\([0-9a-fA-F]*\)"$/\1/'; }

# Validation RFC 3161 d'un jeton $1 pour l'empreinte $2 (si jeton et CA présents).
check_tsr() {
  if [ ! -f "$1" ]; then skip "aucun jeton d'horodatage ($1 absent)";
  elif [ -z "$CA" ]; then skip "jeton présent mais CA de la TSA non fournie (--ca) : date non vérifiée";
  elif openssl ts -verify -digest "$2" -in "$1" -CAfile "$CA" >/dev/null 2>&1; then
    ok "jeton RFC 3161 valide pour l'empreinte (date attestée par la TSA)";
  else bad "jeton RFC 3161 invalide pour cette empreinte/CA"; fi
}

# Empreinte publique d'une clé : sha256(clé) tronqué à 16 hex (= key_id Vigie).
key_fpr() { printf '%s' "$1" | openssl dgst -sha256 -r | sed 's/ .*//' | cut -c1-16; }

# Résout la clé depuis le trousseau via le key_id du fichier JSON $1, si --key
# n'est pas fourni. Confronte l'empreinte de --key au key_id s'il est présent.
resolve_key() {
  local kid; kid="$(json_str "$1" key_id)"
  [ -n "$kid" ] && ok "key_id de l'artefact : $kid"
  if [ -z "$KEY" ] && [ -n "$KEYRING" ] && [ -f "$KEYRING" ] && [ -n "$kid" ]; then
    local line; line="$(grep -E "^${kid}[: ]" "$KEYRING" 2>/dev/null | head -1 || true)"
    if [ -n "$line" ]; then KEY="$(printf '%s' "$line" | sed -E "s/^${kid}[: ]//")"; ok "clé sélectionnée dans le trousseau par key_id";
    else skip "aucune clé pour key_id=$kid dans le trousseau"; fi
  fi
  if [ -n "$KEY" ] && [ -n "$kid" ] && [ "$(key_fpr "$KEY")" != "$kid" ]; then
    bad "empreinte de la clé fournie != key_id de l'artefact (mauvaise clé/rotation)"
  fi
}

# Authenticité du sceau : HMAC-SHA256(empreinte $1, clé) == sceau $2 (si clé).
check_hmac() {
  if [ -z "$KEY" ]; then skip "clé de sceau non fournie (--key) : origine non vérifiée";
  elif [ -z "$2" ]; then skip "artefact non scellé : rien à vérifier avec la clé";
  else
    RECOMP="$(printf '%s' "$1" | openssl dgst -sha256 -hmac "$KEY" -r | sed 's/ .*//')"
    [ "$RECOMP" = "$2" ] && ok "HMAC-SHA256(empreinte, clé) == sceau (origine attestée)" \
      || bad "HMAC recalculé != sceau (clé erronée ou altération)"
  fi
}

echo "Vérification de l'archive : $DIR"

if [ -f "$DIR/snapshot.json" ]; then
  # ======== Mode SNAPSHOT (posture d'archivage du parc) ========
  echo "  (type : instantané de posture)"
  SNAP="$DIR/snapshot.json"; TSR="$DIR/snapshot.tsr"
  S_DIGEST="$(json_str "$SNAP" digest)"
  S_SEAL="$(json_str "$SNAP" seal)"
  [ -n "$S_DIGEST" ] && ok "empreinte présente dans snapshot.json ($S_DIGEST)" || bad "empreinte absente de snapshot.json"
  # La re-canonicalisation du contenu (clés ordonnées, tenants triés) est faite
  # par le vérificateur TS, qui ne peut être reproduit fidèlement en shell seul.
  skip "recalcul de l'empreinte depuis le contenu : via le vérificateur TS (verify.ts / verifySnapshot)"
  resolve_key "$SNAP"
  check_hmac "$S_DIGEST" "$S_SEAL"
  check_tsr "$TSR" "$S_DIGEST"
else
  # ======== Mode RELEVÉ (PDF scellé) ========
  PDF="$DIR/releve.pdf"; RECEIPT="$DIR/receipt.json"; TSR="$DIR/releve.tsr"
  [ -f "$PDF" ]     || { echo "FAIL: ni snapshot.json ni releve.pdf dans $DIR" >&2; exit 1; }
  [ -f "$RECEIPT" ] || { echo "FAIL: receipt.json absent dans $DIR" >&2; exit 1; }
  R_DIGEST="$(json_str "$RECEIPT" digest)"
  R_SEAL="$(json_str "$RECEIPT" seal)"

  # Texte du PDF : pdftotext si disponible, sinon lecture brute (flux non compressé).
  PDF_TEXT=""
  if command -v pdftotext >/dev/null 2>&1; then
    PDF_TEXT="$(pdftotext -layout "$PDF" - 2>/dev/null || true)"
  fi
  if ! printf '%s' "$PDF_TEXT" | grep -q 'Empreinte (sha256)'; then
    PDF_TEXT="$(cat "$PDF")"
  fi
  hex_after() { { printf '%s' "$PDF_TEXT" | grep -o "$1[0-9a-f]*" || true; } | head -1 | sed "s/.*: //"; }
  P_DIGEST="$(hex_after 'Empreinte (sha256) : ')"
  P_SEAL="$(hex_after 'Sceau (hmac-sha256) : ')"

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

  # 3) Authenticité du sceau, puis 4) horodatage.
  resolve_key "$RECEIPT"
  check_hmac "$R_DIGEST" "$R_SEAL"
  check_tsr "$TSR" "$R_DIGEST"
fi

echo "--------------------------------"
if [ "$fail" -eq 0 ]; then
  echo "ARCHIVE VÉRIFIÉE : cohérente et scellée (dans la limite des contrôles exécutés)."
  exit 0
else
  echo "ARCHIVE REJETÉE : au moins un contrôle a échoué."
  exit 1
fi
