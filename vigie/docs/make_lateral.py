#!/usr/bin/env python3
"""docs/screenshots/lateral.png : corrélation déplacement latéral (T1021) -- un même compte
qui ouvre des sessions distantes vers de nombreux hôtes distincts en peu de temps."""
import os
import math
import cairosvg

W, H = 1180, 470
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


# Compte source au centre-gauche, fan-out vers 5 hotes.
sx, sy = 190, 250
hosts = ["srv01", "srv02", "srv03", "srv04", "srv05"]
links, nodes = "", ""
for i, h in enumerate(hosts):
    hx = 620
    hy = 155 + i * 42
    links += f'<line x1="{sx + 70}" y1="{sy}" x2="{hx - 8}" y2="{hy}" stroke="{AMBER}" stroke-width="1.6"/>'
    nodes += f'<rect x="{hx}" y="{hy - 14}" width="150" height="26" rx="6" fill="#2a1518" stroke="{RED}"/>'
    nodes += t(hx + 14, hy + 4, INK, h, 11, True)
    nodes += t(hx + 100, hy + 4, SUB, "RDP/SSH", 9, True)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Deplacement lateral : l'eventail d'hotes fait la preuve", 22, False, "700")}
{t(40, 72, SUB, "Une connexion a distance isolee est normale. Un meme compte qui atteint de NOMBREUX hotes DISTINCTS en peu de temps", 12)}
{t(40, 92, SUB, "est la signature d'un mouvement lateral. On compte les hotes distincts dans la fenetre ; au-dela du seuil -&gt; T1021.", 12)}

{links}
<circle cx="{sx}" cy="{sy}" r="46" fill="#10261a" stroke="{GREEN}"/>
{t(sx, sy - 4, INK, "compte", 11, False, "700", "middle")}
{t(sx, sy + 14, SUB, "jdoe", 11, True, "400", "middle")}
{nodes}

<rect x="430" y="366" width="706" height="26" rx="6" fill="#0b1c22" stroke="{VIOLET}"/>
{t(445, 383, VIOLET, "5 hotes distincts &gt;= seuil (3) en 300s  ->  T1021 / TA0008 (high)", 11, True, "700")}

{box(40, 408, 1096, 48, "#24324a")}
{t(64, 428, SUB, "• Un seul hote, ou le meme hote repete -&gt; silence. Comptes distincts n'additionnent pas. Hors fenetre / autre tenant -&gt; jamais correle.", 10.5)}
{t(64, 446, SUB, "• Cloisonne par (tenant, compte). Correlation : 62 tests (dont 8 deplacement lateral). Scale 129.", 10.5)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "lateral.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
