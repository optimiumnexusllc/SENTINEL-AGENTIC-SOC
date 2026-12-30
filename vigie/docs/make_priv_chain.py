#!/usr/bin/env python3
"""docs/screenshots/priv_chain.png : corrélation chaîne persistance -> escalade -- un compte
fraîchement créé qui obtient aussitôt des privilèges (schéma de porte dérobée admin)."""
import os
import cairosvg

W, H = 1180, 440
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


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{AMBER}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Chaine persistance -&gt; escalade : l'admin fantome", 22, False, "700")}
{t(40, 72, SUB, "Un compte fraichement cree qui obtient AUSSITOT des privileges est un schema classique de porte derobee.", 12)}
{t(40, 92, SUB, "On ne derive la chaine que si la fenetre prouve, sur le MEME compte, une creation PUIS une elevation.", 12)}

{box(70, 150, 300, 96, GREEN)}
{t(220, 180, INK, "Creation de compte", 13.5, False, "700", "middle")}
{t(220, 204, SUB, "T1136 / T1098 (TA0003)", 11, True, "400", "middle")}
{t(220, 226, SUB, "compte : svc_backup", 10.5, True, "400", "middle")}

{box(440, 150, 300, 96, RED)}
{t(590, 180, INK, "Elevation de privileges", 13.5, False, "700", "middle")}
{t(590, 204, SUB, "T1068 / T1548 (TA0004)", 11, True, "400", "middle")}
{t(590, 226, SUB, "meme compte, &lt; 30 min", 10.5, True, "400", "middle")}

{box(810, 150, 326, 96, VIOLET)}
{t(973, 180, INK, "Chaine (critique)", 13.5, False, "700", "middle")}
{t(973, 204, VIOLET, "T1068 / TA0004", 12, True, "700", "middle")}
{t(973, 226, SUB, "-&gt; incident Vigie + SOAR", 10.5, True, "400", "middle")}

{arrow(370, 198, 436, 198, AMBER)}
{arrow(740, 198, 806, 198, AMBER)}

{box(40, 282, 1096, 120, "#24324a")}
{t(64, 310, INK, "Honnete &amp; cloisonne", 13.5, False, "700")}
{t(64, 336, SUB, "• Elevation SEULE (sans creation recente) -&gt; silence. Creation SEULE -&gt; silence. Chaque signal garde ses propres regles.", 11)}
{t(64, 356, SUB, "• Compte different, hors fenetre (30 min) ou autre tenant -&gt; jamais correle. La technique derivee suit l'elevation observee.", 11)}
{t(64, 376, SUB, "• Cloisonne par (tenant, compte). Publiee avec rule_id privilege_escalation. Correlation : 53 tests (dont 9 chaine).", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "priv_chain.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
