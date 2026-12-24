#!/usr/bin/env bash
# Fabrique un TROUSSEAU d'audit (lignes « key_id:clé ») à partir des clés de sceau
# — la courante et les anciennes. Le key_id est l'empreinte publique de Vigie :
# sha256(clé)[0:16]. Le trousseau se donne ensuite à verify-anchor.sh / verify-
# archive.sh / verify-archive-batch.sh via --keyring, qui choisissent la bonne clé
# PAR EMPREINTE — donc une archive/ancre émise avant une rotation reste vérifiable.
#
# Les clés sont lues, dans l'ordre : chaque --key <clé> en argument, puis chaque
# ligne non vide d'un --keys-file <fichier> (une clé par ligne). Rien n'est
# journalisé ; la sortie (qui CONTIENT les clés) va sur stdout — à protéger comme
# un secret (chmod 600, coffre).
#
# Usage :
#   build-keyring.sh [--key <cle>]... [--keys-file <fichier>] > keyring.txt
set -euo pipefail

KEYS=()
KEYS_FILE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --key) KEYS+=("${2:-}"); shift 2 ;;
    --keys-file) KEYS_FILE="${2:-}"; shift 2 ;;
    *) echo "argument inconnu : $1" >&2; exit 2 ;;
  esac
done

if [ -n "$KEYS_FILE" ]; then
  [ -f "$KEYS_FILE" ] || { echo "fichier de clés introuvable : $KEYS_FILE" >&2; exit 2; }
  while IFS= read -r line || [ -n "$line" ]; do
    [ -n "$line" ] && KEYS+=("$line")
  done < "$KEYS_FILE"
fi

if [ "${#KEYS[@]}" -eq 0 ]; then
  echo "usage: build-keyring.sh [--key <cle>]... [--keys-file <fichier>] > keyring.txt" >&2
  exit 2
fi

# Empreinte publique d'une clé (identique à keyFingerprint côté Vigie).
key_fpr() { printf '%s' "$1" | openssl dgst -sha256 -r | sed 's/ .*//' | cut -c1-16; }

emitted=""
for k in "${KEYS[@]}"; do
  [ -n "$k" ] || continue
  kid="$(key_fpr "$k")"
  # Dédoublonnage par key_id (une même clé listée deux fois n'apparaît qu'une fois).
  case " $emitted " in *" $kid "*) continue ;; esac
  emitted="$emitted $kid"
  printf '%s:%s\n' "$kid" "$k"
done
