#!/usr/bin/env python3
"""docs/screenshots/datasource_panel.png : tuile portail « Sources de collecte » -- la face
Vigie de sentinel-soc datasources, depuis le catalogue exporte (garde CI). v4.38.58."""
import os
import cairosvg

W, H = 1180, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, AMBER, RED = "#22D3EE", "#F59E0B", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" '
            f'font-family="{fam}">{esc(s)}</text>')


rows = [
    ("process", "26 technique(s) - seule source de 17", True),
    ("network", "22 technique(s) - seule source de 11", True),
    ("file", "18 technique(s) - seule source de 6", True),
    ("authentication", "13 technique(s) - seule source de 7", True),
    ("email", "6 technique(s) - seule source de 4", True),
    ("host", "4 technique(s) - seule source de 2", True),
]
ry = 206
body = ""
for name, detail, spof in rows:
    lc = AMBER if spof else "#24324a"
    body += box(60, ry, 1060, 40, "#24324a", "#0b1220")
    body += f'<rect x="60" y="{ry}" width="3" height="40" fill="{lc}"/>'
    body += t(80, ry + 25, INK, name, 12.5, True, "700")
    body += t(300, ry + 25, SUB, detail, 11.5)
    ry += 38

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail : sources de collecte (plateforme)", 21, False, "700")}
{t(40, 72, SUB, "La face Vigie de << sentinel-soc datasources >> : sur quelles sources de log repose la detection, lu depuis le catalogue EXPORTE (source unique, garde CI).", 10.6)}
{t(40, 90, SUB, "Niveau plateforme, independant du tenant -- jamais une penalite factice. Les points de defaillance UNIQUES (seule source) sont montres, pas masques.", 10.6)}

{box(40, 118, 1100, 320, CYAN)}
{t(60, 144, CYAN, "Sources de collecte -- 10", 13, False, "700")}
{t(60, 178, SUB, "74 techniques au catalogue - 8 source(s) a point de defaillance unique", 11.5)}
{body}

{box(40, 450, 1100, 44, RED)}
{t(60, 477, RED, "Source la plus critique : process -- seule source de 17 technique(s), sa perte les rend aveugles.", 12, False, "700")}

{t(40, 510, SUB, "<< Seule source >> en toutes lettres (WCAG). Meme source deterministe que la console SENTINEL. Portail 238, content 81. v4.38.58.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "datasource_panel.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
