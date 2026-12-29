#!/usr/bin/env python3
"""docs/screenshots/posture_tile.png : tuile d'accueil regroupant la note globale, sa
tendance et la sparkline navigable des instantanes, en un seul bloc."""
import os
import cairosvg

W, H = 1180, 430
BG, PANEL, INK, SUB = "#0b1220", "#0e1626", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


# Sparkline : 62 -> 82.
series = [("07", 62), ("08", 70), ("09", 73), ("10", 78), ("11", 74), ("12", 82)]
gx, gy, gw, gh = 70, 300, 520, 70
smin, smax = 60, 84
pts = []
for i, (p, s) in enumerate(series):
    x = gx + gw * i / (len(series) - 1)
    y = gy + gh * (1 - (s - smin) / (smax - smin))
    pts.append((x, y, p, s))
poly = " ".join(f"{x:.0f},{y:.0f}" for x, y, _, _ in pts)
dots = ""
for i, (x, y, p, s) in enumerate(pts):
    r = 6 if i == len(pts) - 1 else 4
    dots += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r}" fill="{GREEN}"/>'
    dots += t(x, gy + gh + 22, CYAN, f"2026-{p}", 9.5, True, "400", "middle")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Tuile de posture : l'instant, la trajectoire et le lien, en un bloc", 22, False, "700")}
{t(40, 72, SUB, "La page d'accueil regroupe la note globale, sa tendance mensuelle et la sparkline navigable en une seule tuile.", 12)}

<rect x="40" y="96" width="1100" height="300" rx="12" fill="{PANEL}" stroke="#24324a"/>

<rect x="64" y="116" width="1052" height="40" rx="8" fill="#10261a" stroke="{GREEN}"/>
{t(84, 142, INK, "Note B", 15, False, "700")}
{t(170, 142, SUB, "· score 82/100 — posture de securite (reponse incidents &amp; remediation)", 12)}

<rect x="64" y="170" width="440" height="34" rx="8" fill="#0b1220" stroke="{GREEN}"/>
{t(84, 192, GREEN, "\u25b2", 12)}
{t(104, 192, INK, "Note 82/100 · en hausse", 12, False, "700")}
{t(300, 192, SUB, "+8 pts vs 2026-11", 11, True)}

{t(70, 244, SUB, "Evolution de la note : 62 (2026-07) -&gt; 82 (2026-12) — chaque point renvoie au rapport fige", 11, False, "700")}
<polyline points="{poly}" fill="none" stroke="{GREEN}" stroke-width="2.5"/>
{dots}

{t(40, 418, SUB, "Sens porte par le texte (note, libelle de tendance, serie) ; points cliquables -> /reports/{{periode}}. Accessible (WCAG). Portail 176.", 10.5)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "posture_tile.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
