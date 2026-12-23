#!/usr/bin/env bash
# Régénère docs/screenshots/pdf.png : rend un VRAI relevé PDF produit par le
# générateur de l'API (vigie/apps/api/src/compliance/pdf.ts), puis le convertit
# en PNG. La capture est donc le rendu réel du code, pas une maquette.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
PDF_TS="$HERE/../apps/api/src/compliance/pdf.ts"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

cat > "$TMP/gen.mjs" <<EOF
import { buildPdf } from '$PDF_TS';
import { writeFileSync } from 'node:fs';
const pdf = buildPdf({ blocks: [
  { kind:'h1', text:'Releve de conformite - Vigie' },
  { kind:'p', text:'Tenant (claim) : b1b1b1b1-bbbb-4bbb-8bbb-bbbbbbbbbbbb' },
  { kind:'p', text:'Genere le : 2026-12-23T14:00:00Z' },
  { kind:'p', text:'Profil declare : oui | fabricant=true | entite essentielle=true | entite financiere=false' },
  { kind:'h2', text:'Regimes applicables (3)' },
  { kind:'p', text:'- CRA art. 14 : Obligations de signalement des fabricants (vulnerabilite activement exploitee)' },
  { kind:'p', text:'  Echeances : Alerte precoce (<= 24 h) ; Notification de la vulnerabilite (<= 72 h) ; Rapport final (<= 14 j apres correctif)' },
  { kind:'p', text:'  Source : https://eur-lex.europa.eu/eli/reg/2024/2847/oj#art_14' },
  { kind:'p', text:'- NIS2 art. 23 : Obligations de signalement des incidents importants' },
  { kind:'p', text:'  Echeances : Alerte precoce (<= 24 h) ; Notification d incident (<= 72 h) ; Rapport final (<= 1 mois)' },
  { kind:'p', text:'  Source : https://eur-lex.europa.eu/eli/dir/2022/2555/oj#art_23' },
  { kind:'spacer' },
  { kind:'h2', text:'Scellement' },
  { kind:'p', text:'Empreinte (sha256) : 9f1c4e7a2b6d8f05e3a1c7b9d2f4068a1c3e5079b2d4f6081a3c5e7092b4d6f81' },
  { kind:'p', text:'Sceau (hmac-sha256) : 3b7d1f9028c4a6e5017b9d3f5082a4c6e8091b3d5f7092a4c6e8071b9d3f50824' },
  { kind:'spacer' },
  { kind:'p', text:'Matrice de tracabilite technique - ni certification ni avis juridique. Textes cites depuis EUR-Lex.' },
  { kind:'p', text:'OPTIMIUM NEXUS LLC - Vigie, edition enterprise.' },
]});
writeFileSync('$TMP/sample.pdf', pdf);
EOF

node "$TMP/gen.mjs"
pdftoppm -png -r 110 -singlefile "$TMP/sample.pdf" "$HERE/screenshots/pdf"
echo "écrit $HERE/screenshots/pdf.png"
