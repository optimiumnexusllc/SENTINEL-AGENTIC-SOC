#!/usr/bin/env python3
"""docs/screenshots/quality_cli.png : la console expose la COMPLETUDE de detection
(sentinel-soc quality) -- detecte-t-on ET sait-on repondre ? v4.38.80."""
import os
import cairosvg

W, H = 1180, 500
BG, INK = "#0b1220", "#e6edf7"
TERM_BG, TERM_BD = "#0a0f1a", "#1d2b3a"
GREEN, CYAN, AMBER, RED, SUB, PROMPT = "#22C55E", "#22D3EE", "#F59E0B", "#F87171", "#9bb3c7", "#7ee787"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, c, s, size=13, weight="400"):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{MONO}" xml:space="preserve">{s}</text>'


lines = [
    (PROMPT, "$ sudo sentinel-soc quality"),
    (INK, ""),
    (CYAN, "Completude de detection (source + playbook)"),
    (INK, "  Techniques au catalogue    : 74"),
    (GREEN, "  Completes (source+reponse)  : 74 (100%)"),
    (INK, "  Detection sans reponse      : 0"),
    (INK, "  Sans source de donnees      : 0"),
]
term = ""
y = 150
for col, line in lines:
    term += t(70, y, col, line, 13, "700" if col in (CYAN, PROMPT) else "400")
    y += 27

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="21" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Console : completude de detection (sentinel-soc quality)</text>
<text x="40" y="72" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Le 3e angle de la posture : au-dela de « detecte-t-on ? » (coverage) et « peut-on le prouver ? » (validation), « sait-on REPONDRE ? ».</text>
<text x="40" y="90" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Une detection est COMPLETE si elle a une source de donnees ET un playbook de reponse. Les detections incompletes sont montrees, pas masquees.</text>

<rect x="40" y="108" width="1100" height="300" rx="8" fill="{TERM_BG}" stroke="{TERM_BD}"/>
<circle cx="62" cy="128" r="5" fill="#ff5f56"/><circle cx="80" cy="128" r="5" fill="#ffbd2e"/><circle cx="98" cy="128" r="5" fill="#27c93f"/>
<text x="590" y="132" fill="{SUB}" font-size="10" font-family="{MONO}" text-anchor="middle">sentinel-soc</text>
{term}

<text x="40" y="446" fill="{INK}" font-size="12" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Catalogue livre : 100% actionnable de bout en bout (detecter + repondre)</text>
<text x="40" y="468" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Mapping playbook DERIVE de sentinel_playbooks (source unique). Une detection sans playbook serait listee pour etre outillee.</text>
<text x="40" y="488" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Calcul pur et teste (format_quality / detection_quality) ; contrat CLI verifie en CI. Content 89. v4.38.80.</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "quality_cli.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
