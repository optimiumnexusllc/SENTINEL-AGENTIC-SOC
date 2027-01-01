#!/usr/bin/env python3
"""docs/screenshots/detection_maturity.png : tuile portail « Maturite de detection (plateforme) »
-- la face Vigie de sentinel-soc coverage, depuis le catalogue exporte. v4.38.52."""
import os
import cairosvg

W, H = 1180, 420
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def t(x, y, c, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{esc(s)}</text>')


stats = [("13/14", "tactiques couvertes"), ("74", "techniques au catalogue"),
         ("74", "avec playbook"), ("0", "detection sans reponse")]
cards = ""
x = 60
for val, lbl in stats:
    cards += box(x, 150, 250, 78, "#24324a", "#0b1220")
    cards += t(x + 20, 192, CYAN, val, 26, True, "700")
    cards += t(x + 20, 214, SUB, lbl, 10.5)
    x += 262

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail : maturite de detection (plateforme)", 21, False, "700")}
{t(40, 72, SUB, "La face Vigie de « sentinel-soc coverage » : l'etat de la capacite de detection du produit, lu depuis le catalogue EXPORTE (source unique, garde CI).", 10.6)}
{t(40, 90, SUB, "Niveau plateforme, independant du tenant -- donc jamais une penalite de note. Honnete : les angles morts sont montres, pas masques.", 10.6)}

{box(40, 120, 1100, 120, CYAN)}
{t(60, 144, CYAN, "Capacite de detection", 12.5, False, "700")}
{cards}

{box(40, 256, 1100, 56, AMBER)}
{t(60, 280, AMBER, "Priorite : renforcer « Reconnaissance » (2 techniques detectables)", 12.5, False, "700")}
{t(60, 300, SUB, "La tactique non aveugle la moins couverte en capacite -- ou investir d'abord.", 10)}

{box(40, 328, 1100, 54, VIOLET)}
{t(60, 352, INK, "Tactiques aveugles : Developpement de ressources (TA0042)", 12, False, "700")}
{t(60, 370, SUB, "Hors capacite actuelle (pre-compromission, difficilement detectable) -- montre sans le masquer. Meme source que la console et la tuile analyste.", 10)}

{t(40, 404, SUB, "Non-regression : portail 230. v4.38.52.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "detection_maturity.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
