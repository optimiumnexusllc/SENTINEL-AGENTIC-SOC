#!/usr/bin/env python3
"""Génère docs/screenshots/anchor-now.png : ancrage à la demande — endpoint
POST /export-log/anchor qui archive la tête scellée+horodatée dans le coffre WORM,
+ bouton portail « Ancrer maintenant » (dégradation honnête). SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER = "#22D3EE", "#22C55E", "#F59E0B"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, title, lines, accent):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+16}" y="{y+26}" fill="{INK}" font-size="13.5" font-weight="700">{title}</text>'
    yy = y + 50
    for col, ln in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{col}" font-size="11.5" font-family="{MONO}">{ln}</text>'
        yy += 19
    return s


def arrow(x1, x2, y, label):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-10}" y2="{y}" stroke="{CYAN}" stroke-width="2"/>'
            f'<polygon points="{x2-10},{y-5} {x2},{y} {x2-10},{y+5}" fill="{CYAN}"/>'
            f'<text x="{(x1+x2)/2}" y="{y-10}" fill="{CYAN}" font-size="10.5" text-anchor="middle">{label}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">Ancrage à la demande — la tête scellée archivée dans le coffre WORM</text>
<text x="40" y="70" fill="{CYAN}" font-size="13">POST /platform/compliance/export-log/anchor · rend la garantie anti-réécriture effective (tête passée immuable, opposable)</text>

{box(40, 100, 300, 150, "Portail /platform", [(SUB, "Intégrité de la piste"), (SUB, "d'audit :"), (GREEN, "[Ancrer maintenant]"), (SUB, "(bouton, rôle platform)")], CYAN)}
{arrow(340, 390, 170, "POST (BFF)")}
{box(390, 100, 360, 150, "API anchorHead()", [(SUB, "1. tête = exportLogHead()"), (SUB, "   (sceau HMAC + RFC 3161)"), (SUB, "2. archivePut WORM :"), (GREEN, "   anchors/&lt;hash&gt;/head.json"), (GREEN, "   anchors/&lt;hash&gt;/head.tsr")], GREEN)}
{arrow(750, 800, 170, "SigV4 PUT")}
{box(800, 100, 380, 150, "Coffre WORM (S3 immuable)", [(GREEN, "anchors/ab12…/head.json"), (GREEN, "anchors/ab12…/head.tsr"), (SUB, "immuable -> tête passée"), (SUB, "opposable même si le"), (SUB, "journal est ré-écrit")], AMBER)}

<rect x="40" y="280" width="1140" height="140" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="60" y="308" fill="{INK}" font-size="14" font-weight="700">Dégradation honnête + preuve</text>
<text x="60" y="334" fill="{AMBER}" font-size="12" font-family="{MONO}">coffre non configuré -> {{ archived:false, key:null }} — jamais un faux succès (CLAUDE.md §4)</text>
<text x="60" y="356" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ API e2e : anchored=false sans coffre · 403 hors rôle platform · tête scellée valide (176 tests)</text>
<text x="60" y="378" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ Portail : BFF POST + bouton + message honnête (111 tests) · OpenAPI à jour (contracts-first)</text>
<text x="60" y="402" fill="{SUB}" font-size="12">Prochaine étape : CronJob d'ancrage planifié (réutilise le runner machine d'issue-all).</text>

<text x="40" y="500" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · ancrage à la demande (opérateur) · complète la sonde /integrityz et verify-anchor.sh</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "anchor-now.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
