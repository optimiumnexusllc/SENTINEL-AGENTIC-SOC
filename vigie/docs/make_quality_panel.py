#!/usr/bin/env python3
"""docs/screenshots/quality_panel.png : tuile portail « Detection actionnable (plateforme) »
-- la face Vigie de sentinel-soc quality (catalogue exporte, garde CI). v4.38.81."""
import os
import cairosvg

W, H = 1180, 360
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN = "#22D3EE", "#22C55E"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = "DejaVu Sans Mono,monospace" if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>')


stats = [("74/74", "completes (source + reponse)"), ("0", "detection sans reponse"), ("0", "sans source de donnees")]
cards = ""
x = 60
for val, lbl in stats:
    cards += box(x, 150, 340, 80, "#24324a", "#0b1220")
    cards += t(x + 20, 192, CYAN, val, 26, True, "700")
    cards += t(x + 20, 214, SUB, lbl, 10.5)
    x += 356

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail : detection actionnable (plateforme)", 21, False, "700")}
{t(40, 72, SUB, "La face Vigie de << sentinel-soc quality >> : part des detections COMPLETES (source de donnees ET playbook de reponse), lu depuis le catalogue EXPORTE (garde CI).", 10.6)}
{t(40, 90, SUB, "Niveau plateforme, independant du tenant -- jamais une penalite factice. Les detections incompletes seraient NOMMEES, pas masquees.", 10.6)}

{box(40, 118, 1100, 128, CYAN)}
{t(60, 144, CYAN, "Detection actionnable -- 100%", 13, False, "700")}
{cards}

{box(40, 266, 1100, 44, GREEN)}
{t(62, 293, GREEN, "Catalogue 100% actionnable : chaque detection a une source et un playbook de reponse.", 12, False, "700")}

{t(40, 340, SUB, "Meme source deterministe que la console SENTINEL et les autres tuiles de posture. Portail 256, content 90. v4.38.81.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "quality_panel.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
