#!/usr/bin/env python3
"""docs/screenshots/approval_penalty.png : la gouvernance 4-eyes ferme la boucle --
une action a effet laissee en attente au-dela du seuil PESE sur la note. v4.38.56."""
import os
import cairosvg

W, H = 1180, 470
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, AMBER, RED, GREEN, VIOLET = "#22D3EE", "#F59E0B", "#F87171", "#22C55E", "#A78BFA"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, weight="400", anchor="start"):
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="Inter,Segoe UI,sans-serif">{esc(s)}</text>')


def arrow(x1, y, x2):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2}" y2="{y}" stroke="{VIOLET}" stroke-width="2"/>'
            f'<polygon points="{x2},{y} {x2-8},{y-4} {x2-8},{y+4}" fill="{VIOLET}"/>')


# Boucle : 3 etapes reliees
steps = [
    (60, "Tuile analyste", ["isolate_host HORS DELAI", "en attente depuis 30 h"], RED),
    (440, "Rapport direction", ["Gouvernance : 1 action 4-eyes", "au-dela de 24 h -- a decider"], AMBER),
    (820, "Note (scorecard)", ["-4 : 1 action SOAR a effet", "en attente au-dela du delai"], RED),
]
body = ""
for x, title, lines, col in steps:
    body += box(x, 150, 300, 110, CYAN)
    body += t(x + 18, 176, CYAN, title, 12.5, "700")
    yy = 204
    for ln in lines:
        body += t(x + 18, yy, col if yy == 204 else SUB, ln, 11.5, "700" if yy == 204 else "400")
        yy += 22
for x in (360, 740):
    body += arrow(x, 205, x + 80)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Gouvernance 4-eyes : la boucle est fermee", 21, "700")}
{t(40, 72, SUB, "Une action a effet laissee en attente d'approbation au-dela du seuil (> 24 h) n'est plus seulement affichee : elle PESE sur la note de securite.", 10.6)}
{t(40, 90, SUB, "Meme controle deterministe (summarizeApprovalSla, champ breaching) que la tuile analyste et la ligne Gouvernance du rapport -- une seule verite, du portail a la note.", 10.6)}

{body}

{box(40, 300, 1100, 70, CYAN)}
{t(62, 326, CYAN, "Penalite deterministe", 12.5, "700")}
{t(62, 350, SUB, "W_APPROVAL_OVERDUE = 4 par action en depassement, cumulatif, au cote de la persistance (-6/chaine) et de la surface d'admin ouverte (-8). Plafonne a 0.", 11)}

{box(40, 382, 1100, 66, VIOLET)}
{t(62, 408, INK, "L'IA propose, le code verifie, et l'inaction se voit", 12, "700")}
{t(62, 430, SUB, "CLAUDE.md §5 : aucune action a effet sans controle deterministe -- et desormais, ne PAS decider a temps a un cout mesurable sur la note. API 478, RLS 19. v4.38.56.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "approval_penalty.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
