#!/usr/bin/env python3
"""docs/screenshots/approval_queue.png : tuile portail « File d'approbation 4-eyes »
-- vue analyste transverse des actions a effet en attente. v4.38.52."""
import os
import cairosvg

W, H = 1180, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER = "#22D3EE", "#22C55E", "#F59E0B"
MONO = "DejaVu Sans Mono,monospace"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL, lw=1):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}" stroke-width="{lw}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{esc(s)}</text>')


RED = "#F87171"
# (kind, risk, detail, high, overdue)
rows = [
    ("isolate_host", "risque eleve", "Rancongiciel - INC-2043 - en attente depuis 30 h", True, True),
    ("disable_account", "risque eleve", "Campagne persistante - INC-2041 - en attente depuis 6 h", True, False),
    ("block_ip", "risque faible", "Intrusion reseau - INC-2039 - en attente depuis 2 h", False, False),
]
ry = 214
body = ""
for kind, risk, detail, high, overdue in rows:
    lc = RED if overdue else (AMBER if high else "#24324a")
    bc = RED if overdue else "#24324a"
    body += box(60, ry, 1060, 58, bc, "#0b1220", 1)
    body += f'<rect x="60" y="{ry}" width="3" height="58" fill="{lc}"/>'
    body += t(80, ry + 24, INK, kind, 13, True, "700")
    body += t(80, ry + 44, SUB, risk, 10.5)
    if overdue:
        body += t(300, ry + 26, RED, "HORS DELAI", 10, False, "700")
    body += t(430, ry + 36, SUB, detail, 11)
    # Boutons de decision (role responder)
    body += f'<rect x="900" y="{ry+16}" width="92" height="26" rx="6" fill="#14233a" stroke="#2f4a6b"/>'
    body += t(912, ry + 33, INK, "Approuver", 10)
    body += f'<rect x="1002" y="{ry+16}" width="70" height="26" rx="6" fill="#14233a" stroke="#3a2a2a"/>'
    body += t(1014, ry + 33, RED, "Rejeter", 10)
    ry += 68

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail : file d'approbation 4-eyes (transverse)", 21, False, "700")}
{t(40, 72, SUB, "Toutes les actions a effet dont la decision deterministe est needs_approval et qui restent proposed, TOUS runs confondus.", 10.6)}
{t(40, 90, SUB, "L'analyste voit la charge d'un coup au lieu d'ouvrir chaque run. Meme source que l'endpoint pending-approvals et que approve/reject.", 10.6)}

{box(40, 118, 1080, 320, CYAN)}
{t(60, 144, CYAN, "File d'approbation 4-eyes -- 3", 13, False, "700")}
{t(60, 178, AMBER, "2 a risque eleve", 12, False, "700")}
{t(200, 178, SUB, " - 1 a risque faible - la plus ancienne depuis 30 h - 1 au-dela de 24 h", 12)}
{body}

{box(40, 448, 1080, 14, "#0b1220", "#0b1220")}
{t(40, 462, SUB, "Aucune action declenchee ici : la tuile informe, la decision reste sur la route dediee (role responder) : approuver/rejeter relaie vers les routes existantes (audit cote API). Lecture seule sinon. Portail 240. v4.38.59.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "approval_queue.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
