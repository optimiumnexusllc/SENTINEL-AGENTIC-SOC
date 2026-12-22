#!/usr/bin/env bash
# Build REPRODUCTIBLE des binaires d'agent Vigie (agent, discover, gateway).
#
# Déterministe : mêmes entrées -> mêmes octets de sortie. Flags :
#   -trimpath        : pas de chemins absolus de la machine de build
#   -buildvcs=false  : pas d'estampille VCS (la provenance SLSA porte le commit)
#   -ldflags "-s -w -buildid=" : pas de table de symboles ni de buildid variable
#   CGO_ENABLED=0    : binaire statique, pas de dépendance à la libc de build
#
# Usage :
#   vigie/scripts/build-binaries.sh [DIST] [GOOS] [GOARCH]
# Écrit les binaires et SHA256SUMS dans DIST (déf. vigie/dist).
set -euo pipefail

HERE="$(cd "$(dirname "$0")/.." && pwd)"   # vigie/
DIST="${1:-$HERE/dist}"
export GOOS="${2:-${GOOS:-linux}}"
export GOARCH="${3:-${GOARCH:-amd64}}"
export CGO_ENABLED=0
export SOURCE_DATE_EPOCH="${SOURCE_DATE_EPOCH:-1700000000}"

FLAGS=(-trimpath -buildvcs=false -ldflags "-s -w -buildid=")

mkdir -p "$DIST"
rm -f "$DIST"/vigie-* "$DIST"/SHA256SUMS

build() { # module cmd outname
  local module="$1" cmd="$2" out="$3"
  echo "[build] $out ($GOOS/$GOARCH)"
  ( cd "$HERE/$module" && go build "${FLAGS[@]}" -o "$DIST/$out" "./cmd/$cmd" )
}

build agent          vigie-agent          vigie-agent
build agent          vigie-discover       vigie-discover
build agent-gateway  vigie-agent-gateway  vigie-agent-gateway

( cd "$DIST" && sha256sum vigie-* > SHA256SUMS )
echo "[build] empreintes :"
cat "$DIST/SHA256SUMS"
