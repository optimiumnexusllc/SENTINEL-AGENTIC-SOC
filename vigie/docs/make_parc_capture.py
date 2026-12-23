#!/usr/bin/env python3
"""Génère docs/screenshots/parc.png : tableau de bord conformité multi-tenant
(vue plateforme) — profil, régimes applicables, échéances par tenant. Fidèle à
GET /v1/platform/compliance + vue /platform. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 600
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER, RED = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B", "#EF4444"

# (slug, profil, régimes, en retard, bientôt, accent)
ROWS = [
    ("acme", "Déclaré", "3", "2", "1", RED),
    ("globex", "Déclaré", "1", "0", "2", AMBER),
    ("initech", "Déclaré", "3", "0", "0", GREEN),
    ("umbrella", "Non déclaré", "0", "n/d", "n/d", SUB),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="52" fill="{INK}" font-size="24" font-weight="700">Conformité du parc — vue plateforme</text>
<text x="40" y="80" fill="{CYAN}" font-size="14">Posture agrégée par tenant · profil · régimes · échéances · export JSON et CSV (RFC 4180)</text>

<!-- tuiles de totaux -->
<rect x="40" y="104" width="270" height="70" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="134" fill="{SUB}" font-size="12">TENANTS</text><text x="60" y="162" fill="{INK}" font-size="26" font-weight="800">4</text>
<rect x="326" y="104" width="270" height="70" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="346" y="134" fill="{SUB}" font-size="12">DÉCLARÉS</text><text x="346" y="162" fill="{INK}" font-size="26" font-weight="800">3</text>
<rect x="612" y="104" width="270" height="70" rx="12" fill="{PANEL}" stroke="{RED}"/>
<text x="632" y="134" fill="{SUB}" font-size="12">EN RETARD</text><text x="632" y="162" fill="{RED}" font-size="26" font-weight="800">2</text>
<rect x="898" y="104" width="282" height="70" rx="12" fill="{PANEL}" stroke="{AMBER}"/>
<text x="918" y="134" fill="{SUB}" font-size="12">BIENTÔT DUES</text><text x="918" y="162" fill="{AMBER}" font-size="26" font-weight="800">3</text>

<!-- en-têtes tableau -->
<text x="60" y="226" fill="{SUB}" font-size="13" letter-spacing="1">TENANT</text>
<text x="330" y="226" fill="{SUB}" font-size="13" letter-spacing="1">PROFIL</text>
<text x="620" y="226" fill="{SUB}" font-size="13" letter-spacing="1">RÉGIMES</text>
<text x="820" y="226" fill="{SUB}" font-size="13" letter-spacing="1">EN RETARD</text>
<text x="1010" y="226" fill="{SUB}" font-size="13" letter-spacing="1">BIENTÔT</text>
<line x1="40" y1="238" x2="1240" y2="238" stroke="#223049"/>
'''

y = 282
for slug, profil, reg, over, soon, accent in ROWS:
    svg += f'<rect x="40" y="{y-28}" width="1200" height="56" rx="10" fill="{PANEL}" stroke="#223049"/>'
    svg += f'<rect x="40" y="{y-28}" width="4" height="56" rx="2" fill="{accent}"/>'
    svg += f'<text x="60" y="{y+4}" fill="{INK}" font-size="16" font-weight="700">{slug}</text>'
    pcol = INK if profil == "Déclaré" else SUB
    svg += f'<text x="330" y="{y+4}" fill="{pcol}" font-size="14">{profil}</text>'
    svg += f'<text x="620" y="{y+4}" fill="{INK}" font-size="15">{reg}</text>'
    ocol = RED if over not in ("0", "n/d") else SUB
    scol = AMBER if soon not in ("0", "n/d") else SUB
    svg += f'<text x="820" y="{y+4}" fill="{ocol}" font-size="15" font-weight="600">{over}</text>'
    svg += f'<text x="1010" y="{y+4}" fill="{scol}" font-size="15" font-weight="600">{soon}</text>'
    y += 66

svg += f'''
<text x="40" y="572" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · GET /v1/platform/compliance · echéances dégradées (n/d) si regtimer indisponible</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "parc.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
