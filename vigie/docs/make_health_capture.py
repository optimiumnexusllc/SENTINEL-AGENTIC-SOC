#!/usr/bin/env python3
"""Génère docs/screenshots/health.png : tableau de bord opérateur « santé
d'archivage » (vue plateforme, portail) — bannière d'état, jauge archivés/émis,
compteurs, fraîcheur. Dérivé de la vue parc, mêmes signaux que /metrics. SVG -> PNG."""
import os
import cairosvg

W, H = 1180, 460
BG, CARD, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"


def stat(x, y, label, value, color):
    s = f'<rect x="{x}" y="{y}" width="250" height="96" rx="12" fill="{CARD}" stroke="#223049"/>'
    s += f'<text x="{x+18}" y="{y+28}" fill="{SUB}" font-size="12.5">{label}</text>'
    s += f'<text x="{x+18}" y="{y+68}" fill="{color}" font-size="30" font-weight="800">{value}</text>'
    return s


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="50" fill="{INK}" font-size="24" font-weight="700">Conformité du parc — santé d'archivage</text>
<text x="40" y="78" fill="{CYAN}" font-size="14">Vue plateforme (portail) · dérivée de la vue parc, mêmes signaux que /metrics · coup d'œil opérateur</text>

<!-- bannière d'alerte -->
<rect x="40" y="100" width="1100" height="56" rx="10" fill="{CARD}" stroke="{AMBER}"/>
<circle cx="70" cy="128" r="9" fill="none" stroke="{AMBER}" stroke-width="2"/>
<text x="70" y="133" fill="{AMBER}" font-size="13" text-anchor="middle" font-weight="800">!</text>
<text x="92" y="133" fill="{INK}" font-size="15" font-weight="700">Des relevés ne sont pas archivés — 1 relevé à mettre à l'abri.</text>

<!-- jauge + stats -->
{stat(40, 180, "ARCHIVÉS / ÉMIS", "2/3", GREEN)}
{stat(310, 180, "NON ARCHIVÉS", "1", RED)}
{stat(580, 180, "JAMAIS ÉMIS", "1", AMBER)}
{stat(850, 180, "DERNIÈRE ÉMISSION", "23/12 18:05", SUB)}

<!-- barre de jauge archived/issued -->
<text x="40" y="320" fill="{SUB}" font-size="13">Taux d'archivage (archived / issued)</text>
<rect x="40" y="332" width="1100" height="22" rx="11" fill="#0e1830" stroke="#223049"/>
<rect x="40" y="332" width="733" height="22" rx="11" fill="{GREEN}"/>
<text x="1125" y="349" fill="{INK}" font-size="13" text-anchor="end" font-weight="700">67%</text>

<!-- action -->
<rect x="40" y="378" width="430" height="44" rx="8" fill="#0e1830" stroke="{CYAN}"/>
<text x="255" y="405" fill="{CYAN}" font-size="14" text-anchor="middle" font-weight="700">Émettre + archiver les relevés manquants</text>
<text x="490" y="405" fill="{SUB}" font-size="12.5">-> émission groupée sous leadership (une seule exécution)</text>

<text x="40" y="446" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · apps/portal ArchivalHealth · lib/archival.computeArchivalHealth() · alerte miroir de /metrics</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "health.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
