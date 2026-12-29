#!/usr/bin/env python3
"""docs/screenshots/correlation.png : correlation multi-evenements honnete —
d'un T1110 generique par evenement a la SOUS-TECHNIQUE prouvee par l'agregat."""
import os
import cairosvg

W, H = 1180, 560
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
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="2" marker-end="url(#a)"/>'


# Evenements bruts par connecteur : tous T1110 generique.
evts = ""
for i in range(5):
    y = 130 + i * 34
    evts += box(56, y, 250, 28, SUB)
    evts += t(68, y + 18, INK, f"echec auth  user{i}@corp", 10.5, True)
    evts += t(296, y + 18, AMBER, "T1110", 10, True, "700", "end")
    evts += arrow(306, y + 14, 360, 300, SUB)

# Les 3 motifs derives.
patterns = [
    ("T1110.001", "Devinette", "1 compte · >= 8 essais", AMBER),
    ("T1110.003", "Pulverisation", ">= 5 comptes · peu d'essais", RED),
    ("T1110.004", "Bourrage", ">= 15 comptes distincts", VIOLET),
    ("T1078", "Compromission", "rafale d'echecs PUIS succes", GREEN),
]
pat = ""
for i, (tid, name, cond, col) in enumerate(patterns):
    y = 138 + i * 54
    pat += box(760, y, 376, 46, col)
    pat += t(778, y + 20, INK, f"{name}", 12.5, False, "700")
    pat += t(778, y + 37, SUB, cond, 9.5)
    pat += t(1118, y + 26, col, tid, 12.5, True, "700", "end")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Correlation multi-evenements : deviner vs prouver", 22, False, "700")}
{t(40, 74, SUB, "Un connecteur voit UN evenement (echec T1110 / succes T1078). Le MOTIF n'emerge qu'en agregeant. On ne derive que si l'agregat le PROUVE.", 12)}

{t(56, 118, SUB, "Par evenement (connecteurs)", 12, False, "700")}
{evts}

{box(360, 250, 320, 110, CYAN)}
{t(520, 284, INK, "Correlateur", 14, False, "700", "middle")}
{t(520, 308, SUB, "fenetre glissante", 11, True, "400", "middle")}
{t(520, 326, SUB, "par (tenant, IP source)", 11, True, "400", "middle")}
{t(520, 348, GREEN, "cloisonne par tenant", 11, False, "700", "middle")}
{arrow(680, 305, 756, 164, RED)}
{arrow(680, 305, 756, 218, RED)}
{arrow(680, 305, 756, 272, VIOLET)}
{arrow(680, 305, 756, 326, GREEN)}

{t(760, 134, SUB, "Agregat -> sous-technique prouvee", 12, False, "700")}
{pat}

{box(40, 400, 1096, 120, VIOLET)}
{t(64, 430, INK, "Honnete par construction", 14, False, "700")}
{t(64, 456, SUB, "• La pulverisation (many comptes) ou le bourrage ne sont PAS affirmables sur un seul evenement : seul l'agregat les distingue de la devinette.", 11)}
{t(64, 476, SUB, "• Sans IP source ni horodatage -> aucune correlation (pas d'affirmation hasardeuse). Fenetre expiree -> le motif retombe.", 11)}
{t(64, 496, SUB, "• La detection derivee est une enveloppe OCSF-lite IDENTIQUE -> meme bus, meme enrichissement ATT&amp;CK, meme playbook. 27 tests de correlation.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "correlation.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
