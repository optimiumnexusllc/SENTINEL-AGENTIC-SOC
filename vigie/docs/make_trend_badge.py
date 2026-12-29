#!/usr/bin/env python3
"""docs/screenshots/trend_badge.png : badge de tendance de la note — direction et
ecart par rapport au dernier instantane mensuel scelle, honnete sans reference."""
import os
import cairosvg

W, H = 1180, 430
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


# Trois etats du badge.
cards = [
    ("hausse", "▲", GREEN, "Note 84/100 · en hausse", "+11 pts vs 2026-11 (ref. 73)"),
    ("baisse", "▼", RED, "Note 70/100 · en baisse", "-14 pts vs 2026-11 (ref. 84)"),
    ("sans reference", "–", SUB, "Note 100/100 · pas de reference", "aucun instantane mensuel pour comparer"),
]
cv = ""
for i, (name, arrow, col, line, detail) in enumerate(cards):
    y = 128 + i * 82
    cv += box(64, y, 1052, 66, col)
    cv += t(92, y + 42, col, arrow, 26, False, "800", "middle")
    cv += t(128, y + 30, INK, line, 14, False, "700")
    cv += t(128, y + 52, SUB, detail, 11, True)
    cv += t(1096, y + 40, col, name, 12, False, "700", "end")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Badge de tendance : la trajectoire, pas seulement l'instant", 22, False, "700")}
{t(40, 74, SUB, "Le tableau de bord compare le score courant au dernier instantane mensuel scelle. Sens porte par le texte ET la fleche (jamais la couleur seule).", 12)}
{t(64, 112, VIOLET, "GET /dashboard/trend", 12, True, "700")}
{cv}
{t(64, 410, SUB, "Honnete : sans instantane de reference, direction=none et delta=null (jamais un 0 trompeur). Module pur trend.ts. 5 tests API + 3 portail.", 10.5)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "trend_badge.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
