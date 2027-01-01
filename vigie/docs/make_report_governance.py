#!/usr/bin/env python3
"""docs/screenshots/report_governance.png : ligne « Gouvernance » dans la synthese
direction -- l'arriere d'approbation 4-eyes remonte a la direction. v4.38.54."""
import os
import cairosvg

W, H = 1180, 440
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, AMBER, RED, VIOLET = "#22D3EE", "#F59E0B", "#F87171", "#A78BFA"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, weight="400", anchor="start"):
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="Inter,Segoe UI,sans-serif">{esc(s)}</text>')


lines = [
    ("Note globale B (score 78/100).", SUB, False),
    ("Reponse aux incidents : MTTA 12 min, MTTR 95 min.", SUB, False),
    ("Remediation des vulnerabilites : MTTR 6 h.", SUB, False),
    ("Menace : campagne d'attaque active sur T1078 depuis 4 j -- compromission possible en cours.", RED, True),
    ("Gouvernance : 3 action(s) a effet en attente d'approbation 4-eyes, dont 1 au-dela de 24 h", AMBER, True),
    ("              (la plus ancienne depuis 30 h) -- a decider.", AMBER, False),
    ("Exposition : surface d'administration restreinte a une plage -- conforme.", SUB, False),
]
ly = 172
body = ""
for txt, col, strong in lines:
    body += t(62, ly, col, txt, 13 if strong else 12.5, "700" if strong else "400")
    ly += 29

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Rapport executif : la gouvernance 4-eyes dans la synthese direction", 20, "700")}
{t(40, 72, SUB, "L'arriere d'approbation des actions a effet retarde la reponse reelle : il remonte desormais dans les 3-5 lignes deterministes, juste apres la menace.", 10.6)}
{t(40, 90, SUB, "Nombre en attente, plus ancienne, et ce qui depasse le seuil (24 h). Meme source (pending-approvals, scope RLS) que la tuile analyste et les routes approve/reject.", 10.6)}

{box(40, 118, 1100, 258, CYAN)}
{t(62, 140, CYAN, "Synthese direction", 12.5, "700")}
{body}

{box(40, 388, 1100, 44, VIOLET)}
{t(62, 414, SUB, "Synthese pure et deterministe (memes entrees -> meme texte). Absente si la file est vide. La persistance (menace) et la file (gouvernance) sont lues au meme niveau. API 476, RLS 19. v4.38.54.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "report_governance.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
