#!/usr/bin/env python3
"""docs/screenshots/ransomware.png : correlation rancongiciel (T1486) par chiffrement de
masse -- de nombreux fichiers distincts modifies par un hote en peu de temps."""
import os
import cairosvg

W, H = 1180, 500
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


# Grille de fichiers modifies (signature de masse).
grid = ""
gx, gy = 70, 160
for r in range(5):
    for c in range(10):
        grid += f'<rect x="{gx + c * 26}" y="{gy + r * 22}" width="18" height="16" rx="3" fill="#2a1518" stroke="{RED}"/>'
        grid += f'<line x1="{gx + c * 26 + 3}" y1="{gy + r * 22 + 8}" x2="{gx + c * 26 + 15}" y2="{gy + r * 22 + 8}" stroke="{RED}" stroke-width="1.5"/>'

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{RED}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Correlation rancongiciel : la masse fait la preuve", 22, False, "700")}
{t(40, 74, SUB, "Un fichier modifie n'est rien. Le chiffrement de MASSE -- de nombreux fichiers DISTINCTS modifies par un meme hote en peu", 12)}
{t(40, 94, SUB, "de temps -- est la signature comportementale. On compte les fichiers distincts dans la fenetre ; au-dela du seuil -> T1486.", 12)}

{t(70, 148, SUB, "fs01 : 50 fichiers distincts modifies / chiffres en 120 s", 11, False, "700")}
{grid}

{box(430, 300, 320, 70, RED)}
{t(590, 332, INK, "Chiffrement de masse", 13.5, False, "700", "middle")}
{t(590, 354, SUB, "50 &gt;= seuil, meme hote", 11, True, "400", "middle")}
{arrow(410, 290, 470, 300, RED)}

{box(770, 300, 370, 70, VIOLET)}
{t(788, 332, INK, "T1486 / TA0040 (Impact)", 13, False, "700")}
{t(788, 354, SUB, "-&gt; incident Vigie high_risk (RGPD art. 34)", 10.5)}
{arrow(750, 335, 766, 335, VIOLET)}

{box(40, 392, 1100, 92, "#24324a")}
{t(64, 420, INK, "Honnete &amp; cloisonne", 13.5, False, "700")}
{t(64, 446, SUB, "• Un seul fichier touche 60 fois -&gt; rien (1 fichier distinct). Action de lecture -&gt; rien (pas une modification). Hors fenetre -&gt; rien.", 11)}
{t(64, 466, SUB, "• Cloisonne par (tenant, hote) ; fichiers repartis sur 2 tenants -&gt; aucun n'atteint le seuil. Correlation : 35 tests (dont 8 rancongiciel).", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "ransomware.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
