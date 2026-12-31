#!/usr/bin/env python3
"""docs/screenshots/posture_score.png : la posture reseau pese sur le KPI directeur.
Une surface d'administration ouverte degrade la note du rapport executif (-8). v4.38.30."""
import os
import cairosvg

W, H = 1180, 460
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


def arrow(x1, y, x2, col):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-10}" y2="{y}" stroke="{col}" stroke-width="2"/>'
            f'<path d="M{x2-10},{y-6} L{x2},{y} L{x2-10},{y+6} Z" fill="{col}"/>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "La posture reseau pese sur le KPI directeur", 22, False, "700")}
{t(40, 72, SUB, "La carte de score (A-&gt;F) integre desormais la surface d'administration : une surface ouverte a tous retranche 8 points et apparait en constat.", 11)}

{box(60, 110, 300, 210, GREEN)}
{t(82, 138, GREEN, "Surface restreinte / inconnue", 12, False, "700")}
{t(82, 168, INK, "Note A", 26, False, "700")}
{t(170, 168, SUB, "score 100/100", 13)}
{t(82, 200, SUB, "ADMIN_CIDR=203.0.113.0/24", 10.3, True)}
{t(82, 224, SUB, "Aucune penalite de posture :", 10.5)}
{t(82, 242, SUB, "on ne penalise pas ce qu'on", 10.5)}
{t(82, 260, SUB, "ne mesure pas (unknown/null).", 10.5)}
{t(82, 292, GREEN, "Surface admin restreinte", 11, False, "700")}

{arrow(372, 215, 440, AMBER)}
{t(378, 205, AMBER, "ADMIN_CIDR", 9.5, True)}
{t(388, 234, AMBER, "= any", 9.5, True)}

{box(452, 110, 300, 210, RED)}
{t(474, 138, RED, "Surface ouverte a tous", 12, False, "700")}
{t(474, 168, INK, "Note B", 26, False, "700")}
{t(562, 168, SUB, "score 92/100", 13)}
{t(474, 196, RED, "-8 points (posture)", 11, True, "700")}
{t(474, 222, SUB, "Constat au rapport :", 10.5)}
{t(474, 240, SUB, "\"surface d'administration", 9.8, True)}
{t(474, 256, SUB, " ouverte a tous (SSH 22 +", 9.8, True)}
{t(474, 272, SUB, " API 55000)\"", 9.8, True)}
{t(474, 300, RED, "Visible par la direction", 11, False, "700")}

{box(792, 110, 328, 210, VIOLET)}
{t(814, 138, VIOLET, "Determinisme &amp; honnetete", 12, False, "700")}
{t(814, 166, SUB, "• Penalite unique (pas par", 10.3)}
{t(814, 182, SUB, "  element) : exposition", 10.3)}
{t(814, 198, SUB, "  structurelle.", 10.3)}
{t(814, 224, SUB, "• Seule 'open' penalise ;", 10.3)}
{t(814, 240, SUB, "  'restricted'/'unknown'/null", 10.3)}
{t(814, 256, SUB, "  n'affectent pas la note.", 10.3)}
{t(814, 284, SUB, "• Calcul pur, reproductible.", 10.3)}

{box(60, 346, 1060, 86, CYAN)}
{t(84, 372, INK, "Boucle semantique complete : pare-feu -&gt; posture -&gt; SCORE -&gt; rapport", 12.5, False, "700")}
{t(84, 396, SUB, "La surface admin mesuree par SENTINEL, transmise a Vigie (report-posture) et stockee (RLS), influence enfin la NOTE du rapport executif.", 10.5)}
{t(84, 416, SUB, "Non-regression : scorecard (6, dont penalite posture + non-penalite restricted/unknown/null). API : 416 tests. v4.38.30.", 10.5)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "posture_score.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
