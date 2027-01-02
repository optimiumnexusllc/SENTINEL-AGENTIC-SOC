#!/usr/bin/env python3
"""docs/screenshots/remediate_target_cli.png : `sentinel-soc remediate --target N` retient le
MINIMUM d'actions chiffrables pour une note visee, le reste en appui -- et reste honnete quand
la cible n'est pas atteignable par les seules actions chiffrables."""
import os
import cairosvg

W, H = 1180, 540
BG, INK = "#0b1220", "#e6edf7"
TERM_BG, TERM_BD = "#0a0f1a", "#1d2b3a"
GREEN, CYAN, AMBER, SUB, PROMPT, RED, VIOLET = (
    "#22C55E", "#22D3EE", "#F59E0B", "#9bb3c7", "#7ee787", "#F87171", "#A78BFA")
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, c, s, size=12, weight="400"):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{MONO}" xml:space="preserve">{s}</text>'


lines = [
    (PROMPT, "$ sudo sentinel-soc remediate --target 95", "700"),
    (CYAN, "Plan de remediation - cible 95.0/100", "700"),
    (INK, "  Note courante : 93/100 (note A)", "400"),
    (GREEN, "  Cible         : ATTEIGNABLE - projection 95.9/100", "700"),
    (SUB, "  Actions requises (minimum chiffrable) :", "400"),
    (INK, "    1. [high] (breadth, +2.9 pts) Ajouter une detection couvrant : TA0042", "400"),
    (SUB, "  Actions en appui (non comptees dans la cible) :", "400"),
    (SUB, "    - [high]   (resilience, gain non chiffre) Diversifier 'process' (17 en source unique)", "400"),
    (SUB, "    - [medium] (resilience, gain non chiffre) Source redondante pour 8 SPOF", "400"),
    (INK, "", "400"),
    (PROMPT, "$ sudo sentinel-soc remediate --target 96", "700"),
    (RED, "  Cible         : NON ATTEIGNABLE par les actions chiffrables seules (max +2.9 -> 95.9/100)", "700"),
    (SUB, "  -> la resilience est un levier complementaire, mais son gain n'est pas garanti (honnete).", "400"),
]
term = ""
y = 148
for col, line, wt in lines:
    term += t(70, y, col, line, 12, wt)
    y += 24.5

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="21" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Console : plan de remediation vers une note visee (remediate --target N)</text>
<text x="40" y="72" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">On ne retient que le MINIMUM d'actions chiffrables pour atteindre la cible (selection gloutonne, plus gros gains d'abord) ; le reste passe en appui.</text>

<rect x="40" y="96" width="1100" height="392" rx="8" fill="{TERM_BG}" stroke="{TERM_BD}"/>
<circle cx="62" cy="116" r="5" fill="#ff5f56"/><circle cx="80" cy="116" r="5" fill="#ffbd2e"/><circle cx="98" cy="116" r="5" fill="#27c93f"/>
<text x="560" y="120" fill="{SUB}" font-size="10" font-family="{MONO}" text-anchor="middle">sentinel-soc</text>
{term}

<text x="40" y="518" fill="{INK}" font-size="12" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Cible honnete</text>
<text x="40" y="538" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Seules les actions a gain BORNE et direct (largeur/profondeur) comptent dans la cible ; la resilience reste en appui, jamais promise en chiffres (§4). Cible inatteignable -> dit clairement jusqu'ou on peut aller. Content 110 tests ; contrat CLI en CI. v4.38.95.</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "remediate_target_cli.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
