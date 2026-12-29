#!/usr/bin/env python3
"""docs/screenshots/sparkline.png : mini-courbe (sparkline) de la note sur les
derniers instantanes mensuels, dans la page d'historique du portail."""
import os
import cairosvg

W, H = 1180, 420
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


# Donnees : note mensuelle (ancien -> recent).
series = [("2026-07", 62), ("2026-08", 73), ("2026-09", 78), ("2026-10", 84), ("2026-11", 91)]
# Zone du graphe
gx, gy, gw, gh, pad = 110, 150, 560, 150, 14
smin = min(s for _, s in series)
smax = max(s for _, s in series)
pts = []
for i, (p, s) in enumerate(series):
    x = gx + pad + (gw - 2 * pad) * i / (len(series) - 1)
    y = gy + pad + (gh - 2 * pad) * (1 - (s - smin) / (smax - smin))
    pts.append((x, y, p, s))
poly = " ".join(f"{x:.0f},{y:.0f}" for x, y, _, _ in pts)
dots = ""
for i, (x, y, p, s) in enumerate(pts):
    r = 6 if i == len(pts) - 1 else 4
    dots += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r}" fill="{GREEN}"/>'
    dots += t(x, gy + gh + 22, SUB, p[-2:], 10, True, "400", "middle")
    dots += t(x, y - 12, INK, str(s), 11, True, "700", "middle")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Sparkline : la trajectoire de la note en un trait", 22, False, "700")}
{t(40, 74, SUB, "Dans la page d'historique, une mini-courbe resume l'evolution mensuelle de la note. SVG inline, pur, avec alternative textuelle accessible.", 12)}
{box(90, 128, 600, 200, GREEN)}
{t(110, 150 - 6, SUB, "Evolution de la note : 62 (2026-07) -&gt; 91 (2026-11)", 12, False, "700")}
<polyline points="{poly}" fill="none" stroke="{GREEN}" stroke-width="3"/>
{dots}

{box(720, 128, 420, 200, CYAN)}
{t(744, 156, INK, "Honnete &amp; accessible", 14, False, "700")}
{t(744, 184, SUB, "• Scores lus du plus ANCIEN (gauche)", 11)}
{t(756, 202, SUB, "au plus RECENT (droite).", 11)}
{t(744, 226, SUB, "• Serie vide -&gt; rien (aucun point", 11)}
{t(756, 244, SUB, "invente) ; &lt; 2 points -&gt; pas de courbe.", 11)}
{t(744, 268, SUB, "• Serie plate -&gt; ligne mediane (pas de", 11)}
{t(756, 286, SUB, "division par zero).", 11)}
{t(744, 310, SUB, "• La serie est donnee en texte (aria-", 11)}
{t(756, 328 - 6, SUB, "label) : jamais la couleur seule (WCAG).", 11)}

{t(40, 372, SUB, "Module pur lib/sparkline.ts -&gt; composant ScoreSparkline (figure + figcaption). Tests : 5 unitaires + 2 composant. Portail 166.", 10.5)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "sparkline.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
