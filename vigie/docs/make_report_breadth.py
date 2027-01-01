#!/usr/bin/env python3
"""docs/screenshots/report_breadth.png : la synthese direction lit une campagne sous DEUX
faces -- duree (persistance) et largeur (multi-techniques). v4.38.64."""
import os
import cairosvg

W, H = 1180, 420
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, RED, AMBER = "#22D3EE", "#F87171", "#F59E0B"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, weight="400"):
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="Inter,Segoe UI,sans-serif">{esc(s)}</text>')


lines = [
    ("Note globale B (score 82/100).", SUB, False),
    ("Reponse aux incidents : MTTA 11 min, MTTR 88 min.", SUB, False),
    ("Menace : campagne d'attaque active sur T1110 depuis 4 j -- compromission possible en cours.", RED, True),
    ("Menace (largeur) : entite 203.0.113.5 visee par 3 techniques distinctes -- attaque multi-etapes, a correler.", RED, True),
    ("Gouvernance : 2 action(s) a effet en attente d'approbation 4-eyes (la plus ancienne depuis 6 h).", AMBER, True),
]
ly = 172
body = ""
for txt, col, strong in lines:
    body += t(62, ly, col, txt, 12.5 if strong else 12, "700" if strong else "400")
    ly += 30

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Rapport executif : la menace lue sous deux faces", 21, "700")}
{t(40, 72, SUB, "Une campagne se lit en DUREE (persistance : depuis combien de temps) ET en LARGEUR (multi-techniques : combien de techniques distinctes sur une meme cible).", 10.6)}
{t(40, 90, SUB, "Les deux lignes se suivent dans la synthese deterministe ; chacune absente si son controle ne declenche pas (pas de ligne mensongere, CLAUDE.md §4).", 10.6)}

{box(40, 132, 1100, 200, CYAN)}
{t(62, 156, CYAN, "Synthese direction", 12.5, "700")}
{body}

{box(40, 346, 1100, 56, RED)}
{t(62, 372, RED, "Duree + largeur = deux controles deterministes, une meme source SENTINEL", 12, "700")}
{t(62, 392, SUB, "attack-persistence (duree) et attack-breadth (largeur) alimentent la meme synthese. API 490, RLS 19. v4.38.64.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "report_breadth.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
