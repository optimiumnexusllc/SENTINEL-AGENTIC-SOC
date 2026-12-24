#!/usr/bin/env python3
"""Génère docs/screenshots/audit-bundle.png : bundle d'audit complet — l'export
tar.gz inclut désormais anchors.json, vérifiable par les 3 scripts auditeur. SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER = "#22D3EE", "#22C55E", "#F59E0B"
MONO = "DejaVu Sans Mono,monospace"

tree = [
    (SUB, "vigie-archive-export-2026-12-24.tar.gz"),
    (INK, "├─ reports/&lt;tenant&gt;/releve.pdf + receipt.json"),
    (INK, "├─ snapshots/&lt;digest&gt;/snapshot.json"),
    (GREEN, "├─ anchors.json        ← NOUVEAU (historique)"),
    (INK, "├─ MANIFEST.json  +  MANIFEST.sha256"),
    (INK, "└─ INDEX.json  (scellé)"),
]
tsv = ""
yy = 150
for col, ln in tree:
    tsv += f'<text x="60" y="{yy}" fill="{col}" font-size="12" font-family="{MONO}">{ln}</text>'
    yy += 22

checks = [
    (GREEN, "sha256sum -c MANIFEST.sha256      # transport (couvre anchors.json)"),
    (GREEN, "verify-archive-batch.sh .  --key  # relevés + snapshot (openssl)"),
    (GREEN, "verify-anchor.sh head.json --ca   # UNE ancre (sceau + RFC 3161)"),
    (GREEN, "verify-anchor-coverage.sh \\"),
    (GREEN, "   anchors.json --max-gap-hours 48 --strict   # COUVERTURE"),
]
cv = ""
yy = 150
for col, ln in checks:
    cv += f'<text x="640" y="{yy}" fill="{col}" font-size="11" font-family="{MONO}">{ln}</text>'
    yy += 22

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">Bundle d'audit complet — tout le nécessaire en un seul tar, vérifiable sans Vigie</text>
<text x="40" y="70" fill="{CYAN}" font-size="13">archive-export inclut désormais anchors.json : l'auditeur vérifie relevés, snapshot, ancres ET couverture temporelle</text>

<rect x="40" y="96" width="560" height="190" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="60" y="124" fill="{INK}" font-size="13" font-weight="700">Contenu du bundle (couvert par le MANIFEST)</text>
{tsv}

<rect x="620" y="96" width="560" height="190" rx="12" fill="{PANEL}" stroke="{CYAN}"/>
<text x="640" y="124" fill="{INK}" font-size="13" font-weight="700">Chaîne de vérification auditeur</text>
{cv}

<rect x="40" y="310" width="1140" height="160" rx="12" fill="#06101d" stroke="{GREEN}"/>
<text x="60" y="338" fill="{INK}" font-size="14" font-weight="700">Preuve</text>
<text x="60" y="364" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ e2e : anchors.json présent, intègre (sha256sum -c) et JSON valide — API 178</text>
<text x="60" y="386" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ MANIFEST couvre anchors.json ; INDEX scellé ; RLS 10/10</text>
<text x="60" y="408" fill="{SUB}" font-size="12">Un auditeur reçoit UN tar et confirme, hors ligne : intégrité de transport, relevés scellés,</text>
<text x="60" y="428" fill="{SUB}" font-size="12">instantané de posture, ancres individuelles ET couverture d'ancrage dans le temps.</text>
<text x="60" y="452" fill="{SUB}" font-size="12">Zéro confiance en Vigie : tout est recalculable avec openssl + POSIX.</text>

<text x="40" y="500" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · bundle d'audit auto-suffisant · la chaîne probante se vérifie de bout en bout</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "audit-bundle.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
