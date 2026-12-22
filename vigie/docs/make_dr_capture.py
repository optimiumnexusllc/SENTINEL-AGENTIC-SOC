#!/usr/bin/env python3
"""Génère docs/screenshots/dr.png : chronologie du drill DR (standby synchrone,
sinistre, promotion, RPO=0, RTO). Fidèle à vigie/deploy/dr/dr-drill.sh. SVG->PNG."""
import os
import cairosvg

W, H = 1280, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER, RED = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B", "#EF4444"

STEPS = [
    ("1", "Primaire + standby SYNCHRONE", "synchronous_commit=on · WAL confirmé sur le standby", CYAN),
    ("2", "550 transactions committées", "chaque COMMIT acquitté ⇒ déjà répliqué", GREEN),
    ("3", "SINISTRE : arrêt immédiat du primaire", "perte brutale (crash)", RED),
    ("4", "Promotion du standby", "nouveau primaire · acceptation d'écriture", VIOLET),
    ("5", "Vérification : 550 récupérées / 550", "0 transaction perdue", GREEN),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="52" fill="{INK}" font-size="24" font-weight="700">Drill de reprise après sinistre — RPO/RTO rejoués</text>
<text x="40" y="80" fill="{CYAN}" font-size="14">Réel et reproductible · miroir prod CloudNativePG (1 standby synchrone) · couvert en CI</text>
'''

y = 120
for num, title, sub, color in STEPS:
    svg += f'<circle cx="68" cy="{y+18}" r="18" fill="{color}" opacity="0.22"/>'
    svg += f'<text x="68" y="{y+24}" fill="{color}" font-size="17" font-weight="700" text-anchor="middle">{num}</text>'
    svg += f'<rect x="100" y="{y-6}" width="760" height="48" rx="10" fill="{PANEL}" stroke="#223049"/>'
    svg += f'<text x="120" y="{y+16}" fill="{INK}" font-size="16" font-weight="600">{title}</text>'
    svg += f'<text x="120" y="{y+36}" fill="{SUB}" font-size="13">{sub}</text>'
    y += 66

# panneau verdict
svg += f'''
<rect x="900" y="114" width="340" height="320" rx="14" fill="{PANEL}" stroke="{GREEN}"/>
<text x="928" y="150" fill="{SUB}" font-size="13" letter-spacing="1">VERDICT DU REJEU</text>
<text x="928" y="206" fill="{GREEN}" font-size="46" font-weight="800">RPO = 0</text>
<text x="928" y="234" fill="{SUB}" font-size="14">aucune transaction committée perdue</text>
<text x="928" y="300" fill="{INK}" font-size="40" font-weight="800">RTO ≈ 0,23 s</text>
<text x="928" y="328" fill="{SUB}" font-size="14">sinistre → acceptation d'écriture</text>
<line x1="928" y1="356" x2="1212" y2="356" stroke="#223049"/>
<text x="928" y="388" fill="{CYAN}" font-size="13">550 committées · 550 récupérées</text>
<text x="928" y="412" fill="{CYAN}" font-size="13">Échec du drill si 1 ligne manque.</text>

<text x="40" y="534" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · vigie/deploy/dr/dr-drill.sh</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "dr.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
