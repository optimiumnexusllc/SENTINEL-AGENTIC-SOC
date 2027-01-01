#!/usr/bin/env python3
"""docs/screenshots/kpi_deadline.png : la rangee KPI du tableau de bord gagne une tuile
« Prochaine echeance regl. » (synthese serveur, degradation honnete). v4.38.73."""
import os
import cairosvg

W, H = 1180, 300
BG, INK, SUB = "#0b1220", "#e6edf7", "#9bb3c7"
CARD, BD = "#111a2e", "#24324a"
CYAN, AMBER = "#22D3EE", "#F59E0B"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def tile(x, y, value, label, warn=False):
    bd = AMBER if warn else BD
    val_c = AMBER if warn else CYAN
    s = f'<rect x="{x}" y="{y}" width="176" height="92" rx="10" fill="{CARD}" stroke="{bd}"/>'
    s += f'<text x="{x+18}" y="{y+46}" fill="{val_c}" font-size="26" font-weight="700" font-family="Inter,Segoe UI,sans-serif">{esc(value)}</text>'
    s += f'<text x="{x+18}" y="{y+70}" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">{esc(label)}</text>'
    return s


tiles = [
    ("5", "Incidents", False),
    ("2", "Incidents critiques (S1)", False),
    ("1", "Vulnerabilites P1", False),
    ("3", "Actions a approuver", True),
    ("3 h", "Prochaine echeance regl.", True),
]
x = 40
row = ""
for v, l, w in tiles:
    row += tile(x, 150, v, l, w)
    x += 190

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="21" font-weight="700">Tableau de bord : KPI « prochaine echeance reglementaire »</text>
<text x="40" y="72" fill="{SUB}" font-size="11">La rangee KPI gagne une tuile dediee : le temps avant la prochaine notification due (ou le nombre de depassees), depuis la synthese serveur (summarizeDeadlines).</text>
<text x="40" y="90" fill="{SUB}" font-size="11">Tone d'alerte si une echeance est imminente ou depassee (sens par le texte, WCAG). Omise si regtimer est indisponible -- pas de tuile factice (degradation honnete).</text>
{row}
<text x="40" y="280" fill="{SUB}" font-size="10">Meme source que le bandeau LiveDeadlines et le detail par regime. Portail 253. v4.38.73.</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "kpi_deadline.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
