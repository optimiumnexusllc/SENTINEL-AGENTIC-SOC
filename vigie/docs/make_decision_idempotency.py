#!/usr/bin/env python3
"""docs/screenshots/decision_idempotency.png : la decision 4-eyes est idempotente par etat.
Double-clic sans double effet, feedback exhaustif (jamais de banniere vide). v4.38.60."""
import os
import cairosvg

W, H = 1180, 430
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>')


cards = [
    (GREEN, "Approuver", "201 - etat approved", "Decision enregistree.", "1er clic"),
    (GREEN, "Approuver (rejoue)", "201 - meme etat (replayed)", "Decision enregistree.", "double-clic : sur"),
    (RED, "Rejeter apres coup", "409 - conflit", "Action deja decidee -- aucun double effet.", "bascule refusee"),
]
x = 60
body = ""
for col, title, http, msg, tag in cards:
    body += box(x, 150, 340, 160, col)
    body += t(x + 20, 182, col, title, 14, False, "700")
    body += t(x + 20, 210, SUB, tag, 10.5)
    body += t(x + 20, 244, INK, http, 12, True, "700")
    body += t(x + 20, 278, SUB, msg, 10.5)
    x += 360

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Decision 4-eyes : idempotente par etat, feedback exhaustif", 21, False, "700")}
{t(40, 72, SUB, "Une action a effet ne bascule qu'une fois. Rejouer la MEME decision est sans effet (replayed) ; decider l'inverse apres coup est un conflit -- jamais de bascule silencieuse.", 10.6)}
{t(40, 90, SUB, "Chaque issue a un message (CLAUDE.md §4 : pas d'echec silencieux, pas de banniere vide) : ok / role requis / conflit / introuvable / requete invalide / erreur.", 10.6)}

{body}

{box(40, 330, 1100, 70, CYAN)}
{t(62, 356, CYAN, "Surete au double-clic, sans cle d'idempotence externe", 12.5, False, "700")}
{t(62, 380, SUB, "L'idempotence vient de la transition d'etat en base (proposed -> approved/rejected), verifiee en amont ; l'IA propose, le code verifie. API 479, portail 244. v4.38.60.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "decision_idempotency.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
