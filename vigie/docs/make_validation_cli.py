#!/usr/bin/env python3
"""docs/screenshots/validation_cli.png : la console expose la POSTURE DE VALIDATION BAS
(sentinel-soc validation) -- puis-je PROUVER ce que je detecte ? v4.38.68."""
import os
import cairosvg

W, H = 1180, 540
BG, INK = "#0b1220", "#e6edf7"
TERM_BG, TERM_BD = "#0a0f1a", "#1d2b3a"
GREEN, CYAN, AMBER, RED, SUB, PROMPT = "#22C55E", "#22D3EE", "#F59E0B", "#F87171", "#9bb3c7", "#7ee787"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, c, s, size=13, weight="400"):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{MONO}" xml:space="preserve">{s}</text>'


lines = [
    (PROMPT, "$ sudo sentinel-soc validation"),
    (INK, ""),
    (CYAN, "Posture de validation (detection &lt;-&gt; emulation BAS)"),
    (INK, "  Detections au catalogue    : 74"),
    (GREEN, "  Prouvables par un test BAS  : 52 (70%)"),
    (AMBER, "  Non prouvees (sans test)    : 22"),
    (RED, "  Emulations sans detection   : 9 (angles morts reveles par le BAS)"),
    (SUB, "  A outiller en priorite      : T1531, T1485, T1498, T1499 ..."),
]
term = ""
y = 150
for col, line in lines:
    term += t(70, y, col, line, 13, "700" if col in (CYAN, PROMPT) else "400")
    y += 27

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="21" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Console : posture de validation BAS (sentinel-soc validation)</text>
<text x="40" y="72" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Au-dela de « est-ce que je detecte ? » (coverage) : « puis-je PROUVER que la detection se declenche ? » via un test d'emulation Atomic Red Team.</text>

<rect x="40" y="96" width="1100" height="330" rx="8" fill="{TERM_BG}" stroke="{TERM_BD}"/>
<circle cx="62" cy="116" r="5" fill="#ff5f56"/><circle cx="80" cy="116" r="5" fill="#ffbd2e"/><circle cx="98" cy="116" r="5" fill="#27c93f"/>
<text x="560" y="120" fill="{SUB}" font-size="10" font-family="{MONO}" text-anchor="middle">sentinel-soc</text>
{term}

<text x="40" y="466" fill="{INK}" font-size="12" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Montre les detections NON prouvees, sans les masquer (DORA art. 24 / NIS2 art. 21(2)(f))</text>
<text x="40" y="488" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Appariement tolerant aux sous-techniques. Sans depot Atomic installe : degradation honnete (posture indisponible, pas de faux chiffre).</text>
<text x="40" y="508" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Calcul dans le pack de contenu (sentinel_atomic.format_validation, teste) ; contrat CLI verifie en CI. Content 83. v4.38.68.</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "validation_cli.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
