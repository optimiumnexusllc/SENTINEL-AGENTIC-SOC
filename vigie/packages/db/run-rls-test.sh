#!/usr/bin/env bash
# Applique le schéma puis exécute le test d'isolation RLS.
# Connexion via les variables PG* (PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE).
# En CI, pointer vers un service postgres:16 à base fraîche.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
: "${PGHOST:=localhost}"
: "${PGPORT:=5432}"
: "${PGUSER:=postgres}"
: "${PGDATABASE:=vigie}"
export PGHOST PGPORT PGUSER PGDATABASE

echo "[vigie] application du schéma + RLS…"
psql -v ON_ERROR_STOP=1 -q -f "$DIR/schema.sql"

echo "[vigie] test d'isolation multi-tenant…"
psql -v ON_ERROR_STOP=1 -f "$DIR/test_rls.sql"
