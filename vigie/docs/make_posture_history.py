#!/usr/bin/env python3
"""docs/screenshots/posture_history.png : journal d'audit des changements de posture reseau
(append-only, change-log), cloisonne par tenant (RLS). v4.38.33."""
import os
import cairosvg

W, H = 1180, 440
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


# (date, libelle, plage, couleur)
rows = [
    ("31/12/2026 10:00", "Ouverte a tous", "", AMBER),
    ("30/12/2026 09:00", "Restreinte", "203.0.113.0/24", GREEN),
    ("28/12/2026 14:30", "Ouverte a tous", "", AMBER),
    ("27/12/2026 11:15", "Restreinte", "10.0.0.0/8", GREEN),
]
rr = ""
y = 196
for date, label, cidr, col in rows:
    rr += f'<rect x="70" y="{y-18}" width="1040" height="28" rx="5" fill="#0b1220" stroke="#24324a" stroke-width="1"/>'
    rr += f'<rect x="70" y="{y-18}" width="4" height="28" fill="{col}"/>'
    rr += t(90, y, SUB, date, 10.5, True)
    rr += t(330, y, INK, label + ((" (" + cidr + ")") if cidr else ""), 11, False, "600")
    rr += t(980, y, col, "ouverture" if col == AMBER else "restriction", 10, False, "700")
    y += 36

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Historique de posture reseau : tracabilite d'audit", 21, False, "700")}
{t(40, 72, SUB, "Chaque evolution reelle de la surface d'administration est journalisee (append-only), pas a chaque remontee periodique. Pour audit / autorite.", 10.8)}

{box(48, 108, 1088, 196, CYAN)}
{t(70, 134, CYAN, "Historique de la surface d'administration", 13, False, "700")}
{t(70, 154, SUB, "date du changement · etat · plage · sens (le texte porte le sens, WCAG)", 10)}
<line x1="64" y1="164" x2="1120" y2="164" stroke="#24324a" stroke-width="1"/>
{rr}

{box(48, 320, 540, 104, VIOLET)}
{t(70, 346, INK, "Change-log, pas heartbeat", 12, False, "700")}
{t(70, 370, SUB, "Le service n'ecrit une entree QUE si la posture", 10.3)}
{t(70, 386, SUB, "change (surface/plage) : le timer horaire qui", 10.3)}
{t(70, 402, SUB, "renvoie la meme valeur n'ajoute RIEN.", 10.3)}

{box(604, 320, 532, 104, GREEN)}
{t(626, 346, INK, "Cloisonne &amp; teste", 12, False, "700")}
{t(626, 370, SUB, "Table network_posture_history : RLS forcee", 10.3)}
{t(626, 386, SUB, "(controle 19). e2e : 3 changements / 5 ecritures,", 10.3)}
{t(626, 402, SUB, "isolation tenant. API 421 · portail 211. v4.38.33.", 10.3)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "posture_history.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
