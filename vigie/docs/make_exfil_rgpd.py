#!/usr/bin/env python3
"""docs/screenshots/exfil_rgpd.png : une exfiltration confirmee arme l'obligation de
notification RGPD art. 33 (72 h) — la jonction detection -> obligation reglementaire."""
import os
import cairosvg

W, H = 1180, 460
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


def arrow(x1, y1, x2, y2, col=CYAN):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="2.5" marker-end="url(#a)"/>'


# Chaine en 4 etapes.
steps = [
    (60, GREEN, "Detection SENTINEL", ["correlation exfiltration", "T1041 / TA0010", "(acces + volume)"]),
    (355, CYAN, "Incident Vigie", ["personal_data = VRAI", "derive de la tactique", "(non plus code en dur)"]),
    (650, VIOLET, "SOAR pb-data-breach", ["notifier le DPO", "armer le minuteur", "reglementaire"]),
    (945, RED, "RGPD art. 33", ["notification autorite", "&lt;= 72 h", "EUR-Lex 2016/679"]),
]
blocks = ""
bx_w, bx_h, by = 215, 130, 150
for i, (x, col, title, lines) in enumerate(steps):
    blocks += box(x, by, bx_w, bx_h, col)
    blocks += t(x + bx_w / 2, by + 30, INK, title, 13.5, False, "700", "middle")
    for j, ln in enumerate(lines):
        blocks += t(x + bx_w / 2, by + 58 + j * 22, SUB, ln, 10.5, True, "400", "middle")
    if i < len(steps) - 1:
        blocks += arrow(x + bx_w, by + bx_h / 2, x + bx_w + 80, by + bx_h / 2, SUB)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{SUB}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Exfiltration confirmee -> horloge de notification RGPD (art. 33)", 22, False, "700")}
{t(40, 74, SUB, "Une exfiltration est une violation de donnees personnelles probable. Le drapeau personal_data est DERIVE de la technique/tactique prouvee,", 12)}
{t(40, 94, SUB, "ce qui arme automatiquement l'obligation de notification sous 72 h — la que le detecteur prouve l'exfiltration, jamais sur un simple volume.", 12)}
{blocks}

{box(40, 316, 1096, 104, AMBER)}
{t(64, 346, INK, "Correction honnete (pas de faux silence)", 14, False, "700")}
{t(64, 372, SUB, "• Avant : l'ingestion de detection ecrivait personal_data = false EN DUR -> le playbook violation de donnees ne se declenchait JAMAIS,", 11)}
{t(76, 390, SUB, "l'horloge RGPD restait eteinte meme pour une exfiltration confirmee (un echec silencieux de l'obligation reglementaire).", 11)}
{t(64, 410, SUB, "• Apres : mapping deterministe et conservateur (tactique TA0010 ou techniques T1041/T1048/T1567/T1530, sous-techniques incluses). Marque \u00ab a evaluer sous art. 33 \u00bb, pas une qualification juridique.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "exfil_rgpd.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
