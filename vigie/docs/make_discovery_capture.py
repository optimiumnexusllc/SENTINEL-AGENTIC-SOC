#!/usr/bin/env python3
"""Génère docs/screenshots/discovery.png : découverte réseau en 3 passes de
l'agent (confirmation par seuil, empreinte stable -> expédition idempotente).
Fidèle à vigie/agent/discovery. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 600
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER, RED = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B", "#EF4444"

# (cible, [p1,p2,p3], confirmé)
ROWS = [
    ("10.0.0.1:443", [True, True, True], True, "3/3"),
    ("10.0.0.3:80", [False, True, True], True, "2/3"),
    ("10.0.0.2:22", [True, False, False], False, "1/3"),
    ("10.0.0.4:3306", [False, False, False], False, "0/3"),
]


def dot(x, y, ok):
    return f'<circle cx="{x}" cy="{y}" r="9" fill="{GREEN if ok else RED}" opacity="{1 if ok else 0.55}"/>'


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="52" fill="{INK}" font-size="24" font-weight="700">Découverte réseau — confirmation en 3 passes</text>
<text x="40" y="80" fill="{CYAN}" font-size="14">Un actif n'est confirmé que s'il est vu sur ≥ 2 des 3 passes · empreinte stable → expédition idempotente</text>

<!-- en-têtes -->
<text x="60" y="140" fill="{SUB}" font-size="13">CIBLE</text>
<text x="430" y="140" fill="{SUB}" font-size="13" text-anchor="middle">PASSE 1</text>
<text x="560" y="140" fill="{SUB}" font-size="13" text-anchor="middle">PASSE 2</text>
<text x="690" y="140" fill="{SUB}" font-size="13" text-anchor="middle">PASSE 3</text>
<text x="820" y="140" fill="{SUB}" font-size="13" text-anchor="middle">VU</text>
<text x="980" y="140" fill="{SUB}" font-size="13">VERDICT</text>
<line x1="40" y1="152" x2="1240" y2="152" stroke="#223049"/>
'''

y = 196
for target, passes, confirmed, ratio in ROWS:
    svg += f'<rect x="40" y="{y-28}" width="1200" height="52" rx="10" fill="{PANEL}" stroke="#223049"/>'
    svg += f'<text x="60" y="{y+2}" fill="{INK}" font-size="16" font-weight="600">{target}</text>'
    for i, ok in enumerate(passes):
        svg += dot(430 + i * 130, y - 4, ok)
    svg += f'<text x="820" y="{y+2}" fill="{INK}" font-size="15" text-anchor="middle">{ratio}</text>'
    if confirmed:
        svg += f'<rect x="980" y="{y-20}" width="150" height="34" rx="17" fill="{GREEN}" opacity="0.18"/>'
        svg += f'<text x="998" y="{y+2}" fill="{GREEN}" font-size="14" font-weight="700">✓ Confirmé</text>'
    else:
        label = "Jamais vu" if ratio == "0/3" else "Écarté (instable)"
        svg += f'<rect x="980" y="{y-20}" width="210" height="34" rx="17" fill="{RED}" opacity="0.15"/>'
        svg += f'<text x="998" y="{y+2}" fill="{RED}" font-size="14" font-weight="600">✗ {label}</text>'
    y += 64

svg += f'''
<rect x="40" y="500" width="1200" height="70" rx="12" fill="{PANEL}" stroke="{VIOLET}"/>
<text x="60" y="530" fill="{INK}" font-size="15" font-weight="700">Actifs confirmés → Finding (empreinte disc:host:port) → Client.Ship</text>
<text x="60" y="556" fill="{CYAN}" font-size="13">Redécouverte du même actif = même clé d'idempotence = 0 doublon côté plateforme. Tests Go déterministes.</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "discovery.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
