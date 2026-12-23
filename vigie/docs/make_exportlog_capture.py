#!/usr/bin/env python3
"""Génère docs/screenshots/exportlog.png : journal d'exports append-only —
chaque export du coffre est tracé (acteur, empreinte d'index, nb de relevés,
date) dans export_log, consultable via GET .../archive-export/history. SVG -> PNG."""
import os
import cairosvg

W, H = 1240, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B"

ROWS = [
    ("2026-12-23 21:34", "u-op-admin", "7b02…11de", "12", GREEN),
    ("2026-12-23 09:02", "platform-svc", "3f9a…c201", "12", SUB),
    ("2026-12-22 18:40", "u-op-admin", "a1c4…9f33", "11", SUB),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="22" font-weight="700">Journal d'exports — piste d'audit append-only</text>
<text x="40" y="72" fill="{CYAN}" font-size="13">export_log (table GLOBALE, hors RLS, UPDATE/DELETE révoqués) · GET /v1/platform/compliance/archive-export/history</text>

<rect x="40" y="96" width="700" height="150" rx="12" fill="{PANEL}" stroke="{VIOLET}"/>
<text x="58" y="124" fill="{INK}" font-size="14" font-weight="700">À chaque export</text>
<text x="58" y="150" fill="{SUB}" font-size="12">GET /archive-export produit l'archive…</text>
<text x="58" y="172" fill="{SUB}" font-size="12">…puis INSERT dans export_log :</text>
<text x="58" y="196" fill="{GREEN}" font-size="12" font-family="monospace">{{ actor, index_digest, reports, manifest_digest, at }}</text>
<text x="58" y="224" fill="{AMBER}" font-size="12">append-only : la trace ne peut être ni modifiée ni supprimée.</text>

<rect x="760" y="96" width="440" height="150" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="778" y="124" fill="{INK}" font-size="14" font-weight="700">Garanties</text>
<text x="778" y="150" fill="{SUB}" font-size="12">• qui a extrait quoi et quand</text>
<text x="778" y="172" fill="{SUB}" font-size="12">• empreinte d'index = lien vers l'export exact</text>
<text x="778" y="194" fill="{SUB}" font-size="12">• contrôle RLS 9/9 (append-only vérifié)</text>
<text x="778" y="216" fill="{SUB}" font-size="12">• réservé au rôle plateforme</text>

<rect x="40" y="272" width="1160" height="170" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="300" fill="{INK}" font-size="14" font-weight="700">history — extrait</text>
<text x="60" y="324" fill="{SUB}" font-size="11.5" font-weight="700">DATE</text>
<text x="280" y="324" fill="{SUB}" font-size="11.5" font-weight="700">ACTEUR</text>
<text x="500" y="324" fill="{SUB}" font-size="11.5" font-weight="700">EMPREINTE D'INDEX</text>
<text x="760" y="324" fill="{SUB}" font-size="11.5" font-weight="700">RELEVÉS</text>
'''

y = 352
for ts, who, dig, n, color in ROWS:
    svg += f'<text x="60" y="{y}" fill="{SUB}" font-size="12.5" font-family="monospace">{ts}</text>'
    svg += f'<text x="280" y="{y}" fill="{INK}" font-size="12.5">{who}</text>'
    svg += f'<text x="500" y="{y}" fill="{CYAN}" font-size="12.5" font-family="monospace">{dig}</text>'
    svg += f'<text x="760" y="{y}" fill="{color}" font-size="12.5">{n}</text>'
    y += 28

svg += f'''
<text x="40" y="480" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · db.recordExport() · packages/db export_log (append-only) · piste d'audit de l'export</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "exportlog.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
