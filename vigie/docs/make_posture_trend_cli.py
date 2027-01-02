#!/usr/bin/env python3
"""docs/screenshots/posture_trend_cli.png : la posture gagne la dimension TEMPS. posture-log
enregistre un instantane horodate (journal append-only) ; posture-trend en lit l'evolution.
Degradation honnete : pas de tendance sous deux points."""
import os
import cairosvg

W, H = 1180, 520
BG, INK = "#0b1220", "#e6edf7"
TERM_BG, TERM_BD = "#0a0f1a", "#1d2b3a"
GREEN, CYAN, AMBER, SUB, PROMPT, VIOLET, RED = (
    "#22C55E", "#22D3EE", "#F59E0B", "#9bb3c7", "#7ee787", "#A78BFA", "#F87171")
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, c, s, size=12.5, weight="400"):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{MONO}" xml:space="preserve">{s}</text>'


lines = [
    (PROMPT, "$ sudo sentinel-soc posture-log", "700"),
    (SUB, "Instantane enregistre : 93/100 (note A), 3 risque(s) -> /.../posture-log.jsonl", "400"),
    (INK, "", "400"),
    (PROMPT, "$ sudo sentinel-soc posture-trend", "700"),
    (CYAN, "Tendance de posture de detection", "700"),
    (INK, "  Points au journal : 4", "400"),
    (GREEN, "  Evolution         : 85 -> 93/100 (+8) ^ hausse (note B -> A)", "700"),
    (INK, "  Amplitude         : min 85 - max 93 /100", "400"),
    (INK, "", "400"),
    (PROMPT, "$ sudo sentinel-soc posture-trend   # journal quasi vide", "700"),
    (AMBER, "Tendance de posture indisponible : au moins deux instantanes requis pour une", "400"),
    (AMBER, "tendance (1 instantane(s) dans le journal).", "400"),
]
term = ""
y = 150
for col, line, wt in lines:
    term += t(70, y, col, line, 12.5, wt)
    y += 25

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="21" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Console : la posture dans le temps (posture-log / posture-trend)</text>
<text x="40" y="72" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Au-dela de l'instantane : un journal append-only horodate et sa tendance. On voit la posture progresser (ou regresser), note et amplitude a l'appui.</text>

<rect x="40" y="96" width="1100" height="372" rx="8" fill="{TERM_BG}" stroke="{TERM_BD}"/>
<circle cx="62" cy="116" r="5" fill="#ff5f56"/><circle cx="80" cy="116" r="5" fill="#ffbd2e"/><circle cx="98" cy="116" r="5" fill="#27c93f"/>
<text x="560" y="120" fill="{SUB}" font-size="10" font-family="{MONO}" text-anchor="middle">sentinel-soc</text>
{term}

<text x="40" y="498" fill="{INK}" font-size="12" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Tendance honnete</text>
<text x="40" y="518" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Instantane deterministe (pas la validation BAS runtime) ; journal absent ou moins de deux points -> aucune tendance fabriquee (§4). Points ordonnes par horodatage. Content 118 tests ; contrat CLI en CI. v4.38.96.</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "posture_trend_cli.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
