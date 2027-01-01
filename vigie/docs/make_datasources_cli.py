#!/usr/bin/env python3
"""docs/screenshots/datasources_cli.png : la console SENTINEL expose la couverture par
SOURCE DE DONNEES (sentinel-soc datasources) -- techniques par source et points de
defaillance uniques de collecte, de facon deterministe et honnete. v4.38.57."""
import os
import cairosvg

W, H = 1180, 560
BG, INK = "#0b1220", "#e6edf7"
TERM_BG, TERM_BD = "#0a0f1a", "#1d2b3a"
GREEN, CYAN, AMBER, RED, SUB, PROMPT = "#22C55E", "#22D3EE", "#F59E0B", "#F87171", "#9bb3c7", "#7ee787"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, c, s, size=13, weight="400"):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{MONO}" xml:space="preserve">{s}</text>'


lines = [
    (PROMPT, "$ sudo sentinel-soc datasources"),
    (INK, ""),
    (CYAN, "Couverture par source de donnees (ATT&amp;CK)"),
    (INK, "  Sources de donnees       : 10"),
    (INK, "  Techniques au catalogue  : 74"),
    (INK, "  Techniques par source    :"),
    (AMBER, "    - process          26 technique(s) (seule source de 17)"),
    (AMBER, "    - network          22 technique(s) (seule source de 11)"),
    (INK, "    - file             18 technique(s) (seule source de 6)"),
    (INK, "    - authentication   13 technique(s) (seule source de 7)"),
    (INK, "    - email             6 technique(s) (seule source de 4)"),
    (SUB, "    - host / cloud / registry / dns / web ..."),
    (RED, "  Source la plus critique  : process (seule source de 17 -- sa perte les rend aveugles)"),
]
term = ""
y = 150
for col, line in lines:
    term += t(70, y, col, line, 13, "700" if col in (CYAN, PROMPT) else "400")
    y += 26

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="21" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Console : couverture par source de donnees (sentinel-soc datasources)</text>
<text x="40" y="72" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Sur quelles sources de log repose la detection, et lesquelles sont des points de defaillance UNIQUES : si elles tombent, N techniques deviennent aveugles.</text>

<rect x="40" y="96" width="1100" height="360" rx="8" fill="{TERM_BG}" stroke="{TERM_BD}"/>
<circle cx="62" cy="116" r="5" fill="#ff5f56"/><circle cx="80" cy="116" r="5" fill="#ffbd2e"/><circle cx="98" cy="116" r="5" fill="#27c93f"/>
<text x="560" y="120" fill="{SUB}" font-size="10" font-family="{MONO}" text-anchor="middle">sentinel-soc</text>
{term}

<text x="40" y="496" fill="{INK}" font-size="12" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Montre la fragilite, ne la masque pas</text>
<text x="40" y="518" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Une source « seule source » de nombreuses techniques est un risque de collecte a diversifier (redondance, sources croisees). Deterministe, teste.</text>
<text x="40" y="538" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Calcul dans le pack de contenu, expose par la console ; contrat CLI verifie en CI. Tests : content 80. v4.38.57.</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "datasources_cli.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
