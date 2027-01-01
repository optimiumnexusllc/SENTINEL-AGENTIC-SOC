#!/usr/bin/env python3
"""docs/screenshots/breadth_penalty.png : la largeur d'attaque ferme sa boucle -- une campagne
multi-techniques active PESE sur la note, en miroir de la persistance. v4.38.66."""
import os
import cairosvg

W, H = 1180, 430
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, RED, VIOLET = "#22D3EE", "#F87171", "#A78BFA"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, weight="400"):
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="Inter,Segoe UI,sans-serif">{esc(s)}</text>')


def arrow(x1, y, x2):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2}" y2="{y}" stroke="{VIOLET}" stroke-width="2"/>'
            f'<polygon points="{x2},{y} {x2-8},{y-4} {x2-8},{y+4}" fill="{VIOLET}"/>')


steps = [
    (60, "Tuile analyste", ["203.0.113.5", "3 techniques distinctes"]),
    (350, "Rapport direction", ["Menace (largeur) :", "attaque multi-etapes"]),
    (640, "Reponse SOAR", ["pb-multi-stage-campaign", "escalate / isolate (4-eyes)"]),
    (930, "Note (scorecard)", ["-5 : 1 entite sous", "campagne multi-techniques"]),
]
body = ""
for x, title, lines in steps:
    body += box(x, 150, 210, 110, CYAN)
    body += t(x + 16, 176, CYAN, title, 12, "700")
    yy = 204
    for i, ln in enumerate(lines):
        body += t(x + 16, yy, (RED if i == 0 and x != 60 else INK) if i == 0 else SUB, ln, 10.5, "700" if i == 0 else "400")
        yy += 22
for x in (270, 560, 850):
    body += arrow(x, 205, x + 70)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Largeur d'attaque : la boucle est fermee", 21, "700")}
{t(40, 72, SUB, "Une campagne multi-techniques active (une entite frappee par >= 3 techniques distinctes) n'est plus seulement affichee : elle PESE sur la note.", 10.6)}
{t(40, 90, SUB, "Meme controle deterministe (summarizeAttackBreadth) de la tuile a la note, en miroir exact de la persistance -- une seule verite, du portail au score.", 10.6)}

{body}

{box(40, 300, 1100, 56, CYAN)}
{t(62, 326, CYAN, "Penalite deterministe", 12.5, "700")}
{t(62, 348, SUB, "W_MULTI_STAGE_CAMPAIGN = 5 par entite, au cote de la persistance (-6/chaine) et de la surface d'admin ouverte (-8). Plafonne a 0.", 10.5)}

{box(40, 366, 1100, 50, VIOLET)}
{t(62, 392, INK, "Duree ET largeur pesent chacune sur la note", 12, "700")}
{t(62, 410, SUB, "attack-persistence (-6) et attack-breadth (-5) : les deux faces d'une campagne ont desormais un cout mesurable. API 496, RLS 19. v4.38.66.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "breadth_penalty.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
