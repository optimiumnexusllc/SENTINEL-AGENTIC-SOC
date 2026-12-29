#!/usr/bin/env python3
"""docs/screenshots/rgpd_breach.png : une violation RGPD n'est pas que de la
confidentialite (art. 4(12) = destruction, perte, alteration, divulgation). Le mapping
derive personal_data (art. 33) et high_risk (art. 34) de la technique ATT&CK."""
import os
import cairosvg

W, H = 1180, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


# Trois colonnes = trois atteintes.
cols = [
    (60, CYAN, "Confidentialite", "divulgation / sortie", ["T1041 exfiltration C2", "T1048 protocole alt.", "T1567 service web", "T1530 stockage cloud", "+ tactique TA0010"], "art. 33", False),
    (435, RED, "Disponibilite", "destruction / perte", ["T1485 destruction", "T1486 rancongiciel", "T1561 effacement disque"], "art. 33 + 34", True),
    (810, AMBER, "Integrite", "alteration", ["T1565 manipulation", "de donnees"], "art. 33", False),
]
blocks = ""
cw, cy, ch = 310, 160, 210
for x, col, title, sub, techs, art, high in cols:
    blocks += box(x, cy, cw, ch, col)
    blocks += t(x + cw / 2, cy + 30, INK, title, 15, False, "700", "middle")
    blocks += t(x + cw / 2, cy + 50, SUB, sub, 11, False, "400", "middle")
    yy = cy + 80
    for tech in techs:
        blocks += t(x + 20, yy, SUB, tech, 10.5, True)
        yy += 20
    blocks += t(x + cw / 2, cy + ch - 16, col, art, 12.5, False, "700", "middle")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Une violation RGPD n'est pas que de la confidentialite", 22, False, "700")}
{t(40, 74, SUB, "Art. 4(12) : violation = DESTRUCTION, PERTE, ALTERATION ou DIVULGATION de donnees. Le mapping derive personal_data (art. 33)", 12)}
{t(40, 94, SUB, "et high_risk (art. 34) de la technique/tactique ATT&amp;CK prouvee, de facon deterministe et conservatrice.", 12)}
{blocks}

{box(40, 392, 1100, 92, VIOLET)}
{t(64, 420, INK, "Risque eleve (art. 34) = perte irreversible seulement", 13.5, False, "700")}
{t(64, 446, SUB, "• Destruction / rancongiciel / effacement -&gt; high_risk = VRAI : communication aux personnes concernees (art. 34).", 11)}
{t(64, 466, SUB, "• Exfiltration et alteration -&gt; violation (art. 33) mais risque eleve laisse a l'analyste (depend des donnees). Sous-techniques heritees. API 388.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "rgpd_breach.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
