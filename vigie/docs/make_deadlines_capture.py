#!/usr/bin/env python3
"""Génère docs/screenshots/deadlines.png : volet « échéances en cours » —
incidents ouverts -> obligations -> délais restants, triés par urgence. Fidèle à
/v1/incidents/deadlines + vue /compliance. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"

ROWS = [
    ("En retard", RED, "WZ-host12-5500", "NIS2 art. 23", "notification", "en retard de 5 h"),
    ("Bientôt dû", AMBER, "WZ-host12-5500", "RGPD art. 33", "notification autorité", "dans 9 h"),
    ("À venir", CYAN, "WZ-db7-2100", "CRA art. 14", "alerte précoce", "dans 21 h"),
    ("À venir", CYAN, "WZ-db7-2100", "NIS2 art. 23", "rapport final", "dans 26 j"),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="52" fill="{INK}" font-size="24" font-weight="700">Échéances en cours — compte à rebours vivant</text>
<text x="40" y="80" fill="{CYAN}" font-size="14">Incidents ouverts → obligations (regtimer) → délais restants · rafraîchi chaque seconde</text>
<!-- pastille de navigation -->
<rect x="1070" y="30" width="90" height="30" rx="15" fill="{RED}"/>
<text x="1090" y="50" fill="#fff" font-size="15" font-weight="700">⚠ 2</text>
<text x="1168" y="50" fill="{SUB}" font-size="11">nav</text>

<text x="60" y="128" fill="{SUB}" font-size="13" letter-spacing="1">ÉTAT</text>
<text x="250" y="128" fill="{SUB}" font-size="13" letter-spacing="1">INCIDENT</text>
<text x="540" y="128" fill="{SUB}" font-size="13" letter-spacing="1">RÉGIME</text>
<text x="760" y="128" fill="{SUB}" font-size="13" letter-spacing="1">ÉTAPE</text>
<text x="1010" y="128" fill="{SUB}" font-size="13" letter-spacing="1">RESTE</text>
<line x1="40" y1="140" x2="1240" y2="140" stroke="#223049"/>
'''

y = 182
for state, color, incident, regime, step, remain in ROWS:
    svg += f'<rect x="40" y="{y-28}" width="1200" height="56" rx="10" fill="{PANEL}" stroke="#223049"/>'
    svg += f'<rect x="56" y="{y-16}" width="150" height="30" rx="15" fill="{color}" opacity="0.18"/>'
    svg += f'<text x="72" y="{y+4}" fill="{color}" font-size="13" font-weight="700">{state}</text>'
    svg += f'<text x="250" y="{y+4}" fill="{INK}" font-size="14" font-family="monospace">{incident}</text>'
    svg += f'<text x="540" y="{y+4}" fill="{INK}" font-size="14">{regime}</text>'
    svg += f'<text x="760" y="{y+4}" fill="{SUB}" font-size="14">{step}</text>'
    svg += f'<text x="1010" y="{y+4}" fill="{color}" font-size="14" font-weight="600">{remain}</text>'
    y += 70

svg += f'''
<rect x="40" y="476" width="1200" height="40" rx="8" fill="{PANEL}" stroke="{GREEN}"/>
<text x="60" y="501" fill="{INK}" font-size="13">Source unique : service regtimer (délais cités EUR‑Lex). 503 si injoignable — aucune échéance masquée (CLAUDE.md §4).</text>
<text x="40" y="548" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · GET /v1/incidents/deadlines · vue /compliance</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "deadlines.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
