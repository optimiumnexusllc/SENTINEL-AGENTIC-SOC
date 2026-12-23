#!/usr/bin/env bash
# Vérifie un binaire d'agent AVANT installation sur un hôte — le pendant, côté
# hôte, de l'admission Kyverno qui garde les images en cluster. Contrôle :
#   1) intégrité (empreinte publiée dans SHA256SUMS)
#   2) signature keyless (cosign) émise par le workflow de release de CE dépôt
# Refuse l'installation si l'un échoue. À câbler dans l'installeur/initContainer
# d'hôte (gate de déploiement). N'installe rien lui-même.
#
# Usage : verify-binary.sh <binaire> <bundle.cosign> <SHA256SUMS>
set -euo pipefail

BIN="${1:?binaire requis}"
BUNDLE="${2:?bundle cosign requis}"
SUMS="${3:?fichier SHA256SUMS requis}"

IDENTITY_RE='^https://github.com/optimiumnexusllc/sentinel-agentic-soc/'
OIDC_ISSUER='https://token.actions.githubusercontent.com'

command -v cosign >/dev/null || { echo "cosign introuvable" >&2; exit 2; }

echo "[verify] intégrité ($BIN)"
grep " $(basename "$BIN")\$" "$SUMS" | sha256sum -c - \
  || { echo "ECHEC intégrité : empreinte non conforme" >&2; exit 1; }

echo "[verify] signature keyless ($BIN)"
cosign verify-blob "$BIN" \
  --bundle "$BUNDLE" \
  --certificate-identity-regexp "$IDENTITY_RE" \
  --certificate-oidc-issuer "$OIDC_ISSUER" \
  || { echo "ECHEC signature : non signé par le workflow de release de confiance" >&2; exit 1; }

echo "[verify] OK — binaire intègre et signé ; installation autorisée."
