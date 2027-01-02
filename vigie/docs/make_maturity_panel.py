#!/usr/bin/env python3
"""docs/screenshots/maturity_panel.png : tuile portail « Indice de maturite SOC (plateforme) »
-- la face Vigie de sentinel-soc maturity (catalogue exporte, garde CI). v4.38.83."""
import os
import cairosvg

W, H = 1180, 360
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER = "#22D3EE", "#22C55E", "#F59E0B"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, weight="400"):
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="Inter,Segoe UI,sans-serif">{esc(s)}</text>')


def bar(x, y, w, pct, col):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="14" rx="5" fill="#0b1220" stroke="#24324a"/>'
    s += f'<rect x="{x}" y="{y}" width="{int(w*pct/100)}" height="14" rx="5" fill="{col}"/>'
    return s


axes = [("Couverture des tactiques  x0.4", 93, CYAN), ("Detection actionnable  x0.4", 100, GREEN), ("Resilience de collecte  x0.2", 77, AMBER)]
ay = 210
body = ""
for label, pct, col in axes:
    body += t(70, ay + 12, INK, label, 12)
    body += bar(430, ay, 520, pct, col)
    body += t(965, ay + 12, col, f"{pct}%", 12.5, "700")
    ay += 40

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail : indice de maturite SOC (plateforme)", 21, "700")}
{t(40, 72, SUB, "La face Vigie de « sentinel-soc maturity » : un chiffre directeur (0-100 + lettre) lu du catalogue EXPORTE (garde CI), avec le detail par axe pondere.", 10.6)}
{t(40, 90, SUB, "Explicable, pas une boite noire ; niveau plateforme, independant du tenant. Meme source deterministe que les tuiles de posture (couverture, actionnable, collecte).", 10.6)}

{box(40, 118, 1100, 70, CYAN)}
{t(66, 150, CYAN, "93 / 100", 30, "700")}
{t(210, 150, INK, "note A", 18, "700")}
{t(210, 172, SUB, "indice de maturite de detection (catalogue livre)", 10.5)}

{box(40, 196, 1100, 140, "#24324a")}
{body}

{t(40, 352, SUB, "maturity-index.json (source unique, garde anti-derive CI + test miroir). Portail 258, content 93. v4.38.83.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "maturity_panel.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
