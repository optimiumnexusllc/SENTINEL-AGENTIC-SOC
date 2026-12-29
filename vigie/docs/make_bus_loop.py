#!/usr/bin/env python3
"""docs/screenshots/bus_loop.png : boucle du bus fermee —
ingerer -> normaliser -> events.<tenant> -> correler -> detections.<tenant>."""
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
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="2.4" marker-end="url(#a)"/>'


y0 = 150
stages = [
    (40, "10 connecteurs", "evenements bruts", CYAN, False),
    (268, "normaliser", "OCSF-lite", GREEN, False),
    (496, "events.&lt;tenant&gt;", "topic cloisonne", VIOLET, True),
    (724, "correler", "par (tenant, IP)", AMBER, False),
    (952, "detections.&lt;tenant&gt;", "sous-technique", RED, True),
]
bw, bh = 188, 66
nodes = ""
for i, (x, name, detail, col, mono) in enumerate(stages):
    nodes += box(x, y0, bw, bh, col)
    nodes += t(x + bw / 2, y0 + 28, INK, name, 11.5 if mono else 12.5, mono, "700", "middle")
    nodes += t(x + bw / 2, y0 + 48, SUB, detail, 10, False, "400", "middle")
    if i < len(stages) - 1:
        nodes += arrow(x + bw, y0 + bh / 2, stages[i + 1][0], y0 + bh / 2)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Boucle du bus : ingerer -> correler -> router", 22, False, "700")}
{t(40, 74, SUB, "Le bus semantique n'est pas qu'un tampon : il porte la correlation. events.&lt;tenant&gt; -> detections.&lt;tenant&gt;, cloisonne de bout en bout.", 12)}
{nodes}
{t(590, 110, SUB, "sentinel-scale connectors detect", 11, True, "700", "middle")}

{box(40, 258, 1100, 140, VIOLET)}
{t(64, 288, INK, "Pourquoi c'est structurant", 14, False, "700")}
{t(64, 314, SUB, "• Un detecteur dedie PAR topic events.&lt;tenant&gt; : une IP frappant A ne correle jamais avec B (cloisonnement de bout en bout).", 11)}
{t(64, 334, SUB, "• Offsets commites -> reprise exacte, pas de retraitement. Les topics .dlq et de sortie sont ignores.", 11)}
{t(64, 354, SUB, "• La detection derivee est une enveloppe OCSF-lite identique -> re-consommable, enrichissable (pb-brute-force), rejouable.", 11)}
{t(64, 378, SUB, "• Chaine complete : 10 connecteurs -> normaliser -> events -> correler -> detections. 72 tests Scale (dont 4 sur la boucle).", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "bus_loop.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
