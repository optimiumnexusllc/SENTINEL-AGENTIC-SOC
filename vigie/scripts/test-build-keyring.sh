#!/usr/bin/env bash
# Test de build-keyring.sh : empreinte correcte (= keyFingerprint Vigie), lecture
# args + fichier, dédoublonnage, et trousseau réellement exploitable par
# verify-anchor.sh --keyring.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BK="$HERE/build-keyring.sh"
VA="$HERE/verify-anchor.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
pass=0; fail=0
chk() { if [ "$2" = "$3" ]; then printf 'ok   : %s\n' "$1"; pass=$((pass+1)); else printf 'FAIL : %s (attendu %s, obtenu %s)\n' "$1" "$3" "$2"; fail=$((fail+1)); fi; }

fpr() { printf '%s' "$1" | openssl dgst -sha256 -r | sed 's/ .*//' | cut -c1-16; }

KEY=cle-courante; OLD=cle-ancienne
KID="$(fpr "$KEY")"; OID="$(fpr "$OLD")"

# 1) empreinte + ligne attendues
line="$(bash "$BK" --key "$KEY")"
chk "empreinte en tête de ligne" "$line" "$KID:$KEY"

# 2) args + fichier combinés (2 lignes)
printf '%s\n' "$OLD" > "$TMP/keys.txt"
n="$(bash "$BK" --key "$KEY" --keys-file "$TMP/keys.txt" | wc -l | tr -d ' ')"
chk "clé args + clé fichier = 2 lignes" "$n" "2"

# 3) dédoublonnage par key_id
n2="$(bash "$BK" --key "$KEY" --key "$KEY" | wc -l | tr -d ' ')"
chk "même clé deux fois = 1 ligne" "$n2" "1"

# 4) trousseau exploitable : ancre scellée avec OLD vérifiable après "rotation"
bash "$BK" --key "$KEY" --key "$OLD" > "$TMP/kr.txt"
HH=feedface
SEAL="$(printf '%s' "$HH" | openssl dgst -sha256 -hmac "$OLD" -r | sed 's/ .*//')"
printf '{"head_hash":"%s","seal":"%s","key_id":"%s","timestamp_token":null}' "$HH" "$SEAL" "$OID" > "$TMP/head.json"
if bash "$VA" "$TMP/head.json" --keyring "$TMP/kr.txt" >/dev/null 2>&1; then rc=0; else rc=1; fi
chk "ancre (ancienne clé) vérifiée via trousseau" "$rc" "0"

echo "----"
echo "build-keyring : $pass réussis, $fail échoués"
[ "$fail" -eq 0 ]
