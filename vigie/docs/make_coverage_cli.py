#!/usr/bin/env python3
"""docs/screenshots/coverage_cli.png : la console SENTINEL expose la posture de detection-
engineering ATT&CK (sentinel-soc coverage) -- couverture, lacunes, tactiques aveugles, de
facon deterministe et honnete. v4.38.45."""
import os
import cairosvg

W, H = 1180, 500
BG, INK = "#0b1220", "#e6edf7"
TERM_BG, TERM_BD = "#0a0f1a", "#1d2b3a"
GREEN, CYAN, AMBER, SUB, PROMPT = "#22C55E", "#22D3EE", "#F59E0B", "#9bb3c7", "#7ee787"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, c, s, size=13, weight="400"):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{MONO}" xml:space="preserve">{s}</text>'


lines = [
    (PROMPT, "$ sudo sentinel-soc coverage"),
    (INK, ""),
    (CYAN, "Posture de detection-engineering (ATT&amp;CK)"),
    (INK, "  Techniques au catalogue  : 74"),
    (INK, "  Tactiques couvertes      : 13/14"),
    (GREEN, "  Techniques avec playbook : 74"),
    (GREEN, "  Detection sans reponse   : 0 (lacune a combler)"),
    (AMBER, "  Tactiques aveugles       : 1 (TA0042 Developpement de ressources)"),
    (AMBER, "  Priorite (renforcer)     : TA0043 Reconnaissance (2 detectables)"),
]
term = ""
y = 150
for col, line in lines:
    term += t(70, y, col, line, 13, "700" if col in (CYAN, PROMPT) else "400")
    y += 26

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="21" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Console : posture de detection-engineering (sentinel-soc coverage)</text>
<text x="40" y="72" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Une commande deterministe, lisible par un operateur ou un auditeur : ce que la plateforme sait voir, ce qui n'a pas de reponse, ce qui reste aveugle.</text>

<rect x="40" y="96" width="1100" height="288" rx="8" fill="{TERM_BG}" stroke="{TERM_BD}"/>
<circle cx="62" cy="116" r="5" fill="#ff5f56"/><circle cx="80" cy="116" r="5" fill="#ffbd2e"/><circle cx="98" cy="116" r="5" fill="#27c93f"/>
<text x="560" y="120" fill="{SUB}" font-size="10" font-family="{MONO}" text-anchor="middle">sentinel-soc</text>
{term}

<text x="40" y="424" fill="{INK}" font-size="12" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Honnete par construction</text>
<text x="40" y="446" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Les tactiques aveugles (ex. TA0042 Developpement de ressources, pre-compromission) et les detections sans playbook sont MONTREES, jamais masquees.</text>
<text x="40" y="466" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Calcul deterministe dans le pack de contenu (teste), expose par la console. Tests : content 78 + bash test_coverage_cmd (4 cas). v4.38.50.</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "coverage_cli.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
