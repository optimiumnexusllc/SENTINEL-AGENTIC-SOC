#!/usr/bin/env python3
"""docs/screenshots/maturity_index.png : indice de maturite SOC agrege (sentinel-soc maturity)
-- un score explicable par axes ponderes. v4.38.82."""
import os
import cairosvg

W, H = 1180, 430
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER = "#22D3EE", "#22C55E", "#F59E0B"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, weight="400", anchor="start"):
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="Inter,Segoe UI,sans-serif">{esc(s)}</text>')


def bar(x, y, w, pct, col):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="16" rx="5" fill="#0b1220" stroke="#24324a"/>'
    s += f'<rect x="{x}" y="{y}" width="{int(w*pct/100)}" height="16" rx="5" fill="{col}"/>'
    return s


axes = [("Couverture des tactiques", 0.4, 93, CYAN), ("Detection actionnable", 0.4, 100, GREEN), ("Resilience de collecte", 0.2, 77, AMBER)]
ay = 210
body = ""
for label, wgt, pct, col in axes:
    body += t(70, ay + 13, INK, f"{label}  (x{wgt})", 12.5)
    body += bar(430, ay, 500, pct, col)
    body += t(950, ay + 13, col, f"{pct}%", 13, "700")
    ay += 44

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Console : indice de maturite de detection (sentinel-soc maturity)", 21, "700")}
{t(40, 72, SUB, "Agrege les angles de posture en UN score deterministe et explicable : couverture (breadth) + detection actionnable (depth) + resilience de collecte.", 10.6)}
{t(40, 90, SUB, "Moyenne ponderee (poids sommant a 1), *100. Chaque axe est montre -- pas une boite noire ; meme source deterministe que coverage / quality / datasources.", 10.6)}

{box(40, 118, 1100, 70, CYAN)}
{t(66, 150, CYAN, "93 / 100", 30, "700")}
{t(200, 150, INK, "note A", 18, "700")}
{t(200, 172, SUB, "indice de maturite de detection (catalogue livre)", 10.5)}

{box(40, 196, 1100, 160, "#24324a")}
{body}

{t(40, 392, SUB, "Calcul pur et teste (maturity_index / format_maturity) ; contrat CLI verifie en CI. Content 92. v4.38.82.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "maturity_index.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
