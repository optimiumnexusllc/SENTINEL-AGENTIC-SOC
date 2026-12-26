#!/usr/bin/env python3
"""docs/screenshots/platform-health.png : capstone de sante operationnelle —
les trois fronts de supervision agreges en un verdict. GET /platform/health/posture."""
import os
import cairosvg

W, H = 1180, 540
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"
MONO = "DejaVu Sans Mono,monospace"


def panel(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


# front : (titre, metrique, valeur, etat_couleur, etat_txt)
fronts = [
    ("Ancrage probant", "fresh", "il y a 6 h", GREEN, "frais"),
    ("Renseignement CTI", "stale", "2 périmés", AMBER, "à rafraîchir"),
    ("SLA remédiation", "overdue", "3 dépassements", RED, "en défaut"),
    ("SLA acquittement", "ack_overdue", "1 incident", RED, "en défaut"),
]

cards = ""
for i, (title, metric, val, col, etat) in enumerate(fronts):
    x = 40 + i * 278
    cards += panel(x, 200, 258, 150, col)
    cards += t(x + 20, 232, INK, title, 14, False, "700")
    cards += f'<circle cx="{x + 228}" cy="226" r="8" fill="{col}"/>'
    cards += t(x + 20, 268, SUB, metric, 11, True)
    cards += t(x + 20, 298, INK, val, 15, False, "700")
    cards += t(x + 20, 330, col, etat, 13, False, "700")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Santé opérationnelle de la plateforme — un verdict, quatre fronts", 20, False, "700")}
{t(40, 72, CYAN, "GET /platform/health/posture (rôle plateforme) — le capstone de supervision pour l'exploitant", 13)}

{panel(40, 96, 1100, 72, AMBER)}
<circle cx="78" cy="132" r="16" fill="{AMBER}"/>
<text x="78" y="138" fill="#06101d" font-size="18" font-weight="700" text-anchor="middle">!</text>
{t(108, 126, INK, "verdict : DÉGRADÉE", 16, False, "700")}
{t(108, 150, SUB, "2 signal CTI périmés · 3 vulnérabilités en dépassement · 1 incident non acquitté", 12, False)}

{cards}

{panel(40, 374, 1100, 60, "#24324d")}
{t(64, 410, SUB, "Un parc jamais ancré n'est pas « dégradé » de ce seul fait. Comptes agrégés : aucune donnée tenant exposée.", 12)}

{panel(40, 450, 1100, 62, CYAN)}
{t(64, 478, INK, "Distinct et complémentaire", 13, False, "700")}
{t(64, 500, SUB, "/compliance/posture = intégrité de la chaîne probante · /healthz,/readyz,/integrityz = sondes k8s publiques · ici = santé ops authentifiée.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "platform-health.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
