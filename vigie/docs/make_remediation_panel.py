#!/usr/bin/env python3
"""docs/screenshots/remediation_panel.png : la tuile « Prochaines actions » du portail Vigie --
la face portail de `sentinel-soc remediate`. Note courante -> potentielle + gain chiffrable, et
les actions priorisees (priorite en toutes lettres, axe, gain)."""
import os
import cairosvg

W, H = 1180, 500
BG, CARD, INK, SUB = "#0b1220", "#0d1526", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED, BORDER = "#22D3EE", "#22C55E", "#F59E0B", "#F87171", "#24324a"
SANS = "Inter,Segoe UI,sans-serif"


def tx(x, y, c, s, size=13, weight="400", anchor="start"):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{SANS}" text-anchor="{anchor}">{s}</text>'


items = [
    (RED, "PRIORITAIRE", "largeur · +2.9 pts",
     "Ajouter au moins une detection couvrant : TA0042 Developpement de ressources",
     "1 tactique(s) ATT&amp;CK sans aucune detection (angle mort)."),
    (RED, "PRIORITAIRE", "resilience · gain non chiffre",
     "Diversifier la collecte de 'process' : ajouter une source corroborante (17 tech. en source unique)",
     "Si 'process' cesse d'etre collecte, 17 technique(s) deviennent aveugles."),
    (AMBER, "SECONDAIRE", "resilience · gain non chiffre",
     "Ajouter une source redondante pour les 8 source(s) a point de defaillance unique",
     "Chaque source a point unique est un maillon de collecte non redonde."),
]
body = ""
y = 168
for col, prio, gain, action, why in items:
    body += f'<rect x="56" y="{y-16}" width="4" height="54" rx="2" fill="{col}"/>'
    body += tx(74, y, INK, prio, 11, "700")
    body += tx(180, y, CYAN, gain, 11)
    body += tx(74, y + 20, INK, action, 12.5)
    body += tx(74, y + 38, SUB, why, 11)
    y += 74

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="{SANS}">
<rect width="{W}" height="{H}" fill="{BG}"/>
{tx(40, 46, INK, "Portail Vigie : tuile « Prochaines actions »", 21, "700")}
{tx(40, 72, SUB, "La face portail de sentinel-soc remediate : le plan priorise, lu depuis le catalogue EXPORTE (remediation.json, source unique, garde anti-derive CI).", 11.5)}

<rect x="36" y="96" width="1108" height="330" rx="12" fill="{CARD}" stroke="{BORDER}"/>
{tx(60, 134, INK, "Prochaines actions — 93/100 ", 17, "700")}
{tx(336, 134, GREEN, "&#8594; 95.9/100", 17, "700")}
{tx(476, 134, SUB, "(gain chiffrable +2.9)", 13)}
<rect x="60" y="148" width="1060" height="1" fill="{BORDER}"/>
{body}

{tx(40, 462, SUB, "Niveau plateforme (independant du tenant) · priorite en toutes lettres (WCAG) · gain chiffre seulement pour largeur/profondeur, qualitatif sinon (§4).", 11)}
{tx(40, 484, SUB, "Tuile RemediationPanel + lib remediation.ts, testees (vitest). Export export_remediation.py garde en CI. Portail 266 tests. v4.38.94.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "remediation_panel.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
