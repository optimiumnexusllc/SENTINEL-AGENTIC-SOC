#!/usr/bin/env python3
"""Génère docs/screenshots/export.png : export du coffre en tar.gz —
GET /v1/platform/compliance/archive-export empaquette relevés scellés + snapshot
(tar USTAR from scratch + gzip), prêt pour le runner de vérification en lot.
Récupérer et valider un export en deux commandes. SVG -> PNG."""
import os
import cairosvg

W, H = 1240, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B"


def box(x, y, w, h, title, lines, accent, tc=None):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+16}" y="{y+26}" fill="{tc or INK}" font-size="14" font-weight="700">{title}</text>'
    yy = y + 48
    for ln in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{SUB}" font-size="11.5" font-family="monospace">{ln}</text>'
        yy += 19
    return s


def arrow(x1, y, x2, color):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-11}" y2="{y}" stroke="{color}" stroke-width="2"/>'
            f'<path d="M {x2-11} {y-6} L {x2} {y} L {x2-11} {y+6} Z" fill="{color}"/>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="22" font-weight="700">Export du coffre en tar.gz — récupérer et vérifier en deux commandes</text>
<text x="40" y="72" fill="{CYAN}" font-size="13">GET /v1/platform/compliance/archive-export · tar USTAR écrit from scratch + gzip · prêt pour le runner en lot</text>

{box(40, 96, 330, 150, "1 · Collecte (par tenant)", ["relevé scellé report() -> PDF", "+ reçu (empreinte + sceau)", "+ snapshot de posture du parc", "tenants triés -> déterministe"], CYAN)}
{box(400, 96, 330, 150, "2 · Empaquetage", ["tar USTAR (en-têtes 512o,", "   checksum, from scratch)", "gzip (node:zlib)", "Content-Disposition: attachment"], VIOLET)}
{box(760, 96, 440, 150, "3 · Arborescence + manifeste", ["reports/&lt;slug&gt;/releve.pdf + receipt.json", "snapshots/&lt;empreinte&gt;/snapshot.json", "MANIFEST.json (sceau) + MANIFEST.sha256", "(layout attendu par le runner en lot)"], GREEN, GREEN)}

{arrow(370, 171, 400, CYAN)}
{arrow(730, 171, 760, VIOLET)}

<rect x="40" y="276" width="1160" height="150" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="304" fill="{INK}" font-size="14" font-weight="700">Côté auditeur — deux commandes</text>
<text x="60" y="334" fill="{GREEN}" font-size="13" font-family="monospace">curl -H "Authorization: Bearer $TOK" .../archive-export -o export.tar.gz &amp;&amp; tar -xzf export.tar.gz -C ./audit</text>
<text x="60" y="360" fill="{GREEN}" font-size="13" font-family="monospace">cd audit &amp;&amp; sha256sum -c MANIFEST.sha256   # intégrité du transport, AVANT la crypto</text>
<text x="60" y="386" fill="{GREEN}" font-size="13" font-family="monospace">vigie/scripts/verify-archive-batch.sh ./audit --key $KEY --csv audit.csv</text>
<text x="60" y="414" fill="{AMBER}" font-size="12">Défense en profondeur : MANIFEST.sha256 (aucun fichier altéré ni manquant) puis sceaux/horodatage. Prouvé de bout en bout (e2e).</text>

<text x="40" y="484" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · platform.service.archiveExport() · platform/tar.ts (USTAR from scratch)</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "export.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
