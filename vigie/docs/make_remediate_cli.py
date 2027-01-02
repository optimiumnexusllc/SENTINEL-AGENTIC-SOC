#!/usr/bin/env python3
"""docs/screenshots/remediate_cli.png : la console transforme la posture en un PLAN DE
REMEDIATION priorise et chiffre (sentinel-soc remediate) -- chaque lacune reelle devient une
action concrete, avec le gain de note estime quand il est honnetement calculable."""
import os
import cairosvg

W, H = 1180, 540
BG, INK = "#0b1220", "#e6edf7"
TERM_BG, TERM_BD = "#0a0f1a", "#1d2b3a"
GREEN, CYAN, AMBER, SUB, PROMPT, VIOLET, RED = (
    "#22C55E", "#22D3EE", "#F59E0B", "#9bb3c7", "#7ee787", "#A78BFA", "#F87171")
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, c, s, size=12.5, weight="400"):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{MONO}" xml:space="preserve">{s}</text>'


lines = [
    (PROMPT, "$ sudo sentinel-soc remediate", "700"),
    (INK, "", "400"),
    (CYAN, "Plan de remediation de posture", "700"),
    (INK, "  Note courante   : 93/100 (note A)", "400"),
    (GREEN, "  Gain chiffrable : +2.9 -> 95.9/100  (largeur/profondeur ; resilience non chiffree)", "700"),
    (SUB, "  Actions priorisees :", "400"),
    (RED, "    1. [high] (breadth, +2.9 pts) Ajouter une detection couvrant : TA0042 Developpement", "400"),
    (SUB, "       de ressources", "400"),
    (SUB, "       -> 1 tactique(s) ATT&amp;CK sans aucune detection (angle mort).", "400"),
    (AMBER, "    2. [high] (resilience, gain non chiffre) Diversifier la collecte de 'process' :", "400"),
    (SUB, "       ajouter une source corroborante pour ses 17 technique(s) en source unique", "400"),
    (SUB, "       -> Si 'process' cesse d'etre collecte, 17 technique(s) deviennent aveugles.", "400"),
    (AMBER, "    3. [medium] (resilience, gain non chiffre) Ajouter une source redondante pour", "400"),
    (SUB, "       les 8 source(s) a point de defaillance unique", "400"),
]
term = ""
y = 150
for col, line, wt in lines:
    term += t(70, y, col, line, 12.5, wt)
    y += 24

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="21" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Console : plan de remediation priorise et chiffre (sentinel-soc remediate)</text>
<text x="40" y="72" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">La posture ne se contente pas de constater : elle propose QUOI FAIRE d'abord. Chaque lacune reelle -> une action concrete, l'axe levee et le gain de note estime.</text>

<rect x="40" y="96" width="1100" height="392" rx="8" fill="{TERM_BG}" stroke="{TERM_BD}"/>
<circle cx="62" cy="116" r="5" fill="#ff5f56"/><circle cx="80" cy="116" r="5" fill="#ffbd2e"/><circle cx="98" cy="116" r="5" fill="#27c93f"/>
<text x="560" y="120" fill="{SUB}" font-size="10" font-family="{MONO}" text-anchor="middle">sentinel-soc</text>
{term}

<text x="40" y="518" fill="{INK}" font-size="12" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Chiffrage honnete</text>
<text x="40" y="538" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Le gain de note n'est chiffre que pour la largeur et la profondeur (effet direct et borne sur l'axe : poids x part x 100). La resilience reste qualitative -- aucun chiffre invente (§4). Priorise high -> medium. Content 104 tests ; contrat CLI en CI. v4.38.93.</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "remediate_cli.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
