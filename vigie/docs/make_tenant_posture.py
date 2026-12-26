#!/usr/bin/env python3
"""docs/screenshots/tenant-posture.png : bandeau de posture tenant sur
l'accueil du portail, derive de GET /dashboard/summary (bloc posture)."""
import os
import cairosvg

W, H = 1180, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def panel(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


tiles = [
    ("Incidents", "7"),
    ("Incidents critiques (S1)", "2"),
    ("Vulnerabilites P1", "3"),
    ("Vulnerabilites", "41"),
    ("Actions a approuver", "1"),
    ("Executions de playbook", "12"),
]
tiles_svg = ""
tw, th, gap = 352, 92, 16
for i, (label, val) in enumerate(tiles):
    col = i % 3
    row = i // 3
    x = 40 + col * (tw + gap)
    y = 300 + row * (th + gap)
    tiles_svg += panel(x, y, tw, th, "#24324d")
    tiles_svg += t(x + 20, y + 46, INK, val, 30, True, "700")
    tiles_svg += t(x + 20, y + 72, SUB, label, 12)

body = '''{\\n  "verdict": "degraded",\\n  "sla_overdue": 4,\\n  "incidents_overdue": 2,\\n  "findings": [\\n    "4 vulnerabilite(s) hors delai SLA",\\n    "2 incident(s) non acquitte(s) dans les delais"\\n  ]\\n}'''
json_lines = body.split("\\n")
json_svg = ""
for i, ln in enumerate(json_lines):
    json_svg += t(660, 112 + i * 20, SUB, ln.replace("<", "&lt;").replace(">", "&gt;"), 12, True)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail — Tableau de bord : posture du tenant", 22, False, "700")}

{panel(40, 72, 580, 180, AMBER)}
{t(64, 104, AMBER, "Posture : a traiter", 18, False, "700")}
{t(64, 134, SUB, "4 vulnerabilite(s) hors delai SLA", 13)}
{t(64, 160, SUB, "2 incident(s) non acquitte(s) dans les delais", 13)}
{t(64, 210, SUB, "Bandeau role=status ; libelle + liste, jamais la couleur seule.", 11)}
{t(64, 232, SUB, "« dans les clous » (vert) quand les deux compteurs sont a zero.", 11)}

{panel(640, 72, 500, 180, CYAN)}
{t(660, 100, INK, "GET /v1/dashboard/summary — bloc posture", 12, False, "700")}
{json_svg}

{t(40, 288, SUB, "Tuiles KPI (inchangees) sous le bandeau :", 12, False, "700")}
{tiles_svg}

{panel(40, 500, 1100, 44, VIOLET)}
{t(64, 528, SUB, "Compteurs calcules par tenant via summarizeSla / summarizeIncidentSla ; ancrage et CTI restent globaux (vue plateforme).", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "tenant-posture.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
