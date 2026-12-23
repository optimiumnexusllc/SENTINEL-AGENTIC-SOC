#!/usr/bin/env python3
"""Génère docs/screenshots/archive.png : archivage WORM du relevé à l'émission
(PDF scellé + jeton RFC 3161 + reçu JSON poussés vers un coffre S3, signés SigV4).
Dégradation honnête si le coffre n'est pas configuré. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B"


def box(x, y, w, h, title, lines, accent):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+18}" y="{y+30}" fill="{INK}" font-size="15" font-weight="700">{title}</text>'
    yy = y + 54
    for ln in lines:
        s += f'<text x="{x+18}" y="{yy}" fill="{SUB}" font-size="12.5">{ln}</text>'
        yy += 21
    return s


def arrow(x1, y, x2, label, color):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-12}" y2="{y}" stroke="{color}" stroke-width="2"/>'
            f'<path d="M {x2-12} {y-6} L {x2} {y} L {x2-12} {y+6} Z" fill="{color}"/>'
            f'<text x="{(x1+x2)//2}" y="{y-12}" fill="{SUB}" font-size="12" text-anchor="middle">{label}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="52" fill="{INK}" font-size="24" font-weight="700">Archivage WORM du relevé à l'émission (coffre S3)</text>
<text x="40" y="80" fill="{CYAN}" font-size="14">Client S3 écrit from scratch (signature AWS SigV4, zéro dépendance) · secrets via OpenBao · dégradation honnête</text>

{box(40, 120, 340, 180, "1 · POST /compliance/issue", ["relevé PDF scellé (empreinte + HMAC)", "jeton d'horodatage RFC 3161 (.tsr)", "reçu JSON {acteur, empreinte, dates}", "archive AVANT l'insertion registre"], CYAN)}
{box(470, 120, 360, 180, "2 · PUT signé SigV4 (3 objets)", ["releves/&lt;tenant&gt;/&lt;empreinte&gt;/releve.pdf", "                               /releve.tsr", "                               /receipt.json", "Authorization: AWS4-HMAC-SHA256…", "x-amz-content-sha256 = SHA-256(corps)"], VIOLET)}
{box(920, 120, 320, 180, "3 · Coffre WORM", ["objets immuables (write-once)", "retenus pour l'audit (CRA/NIS2…)", "archived=true inscrit au registre", "(append-only : statut connu à l'INSERT)"], GREEN)}

{arrow(380, 210, 470, "octets", CYAN)}
{arrow(830, 210, 920, "PUT", VIOLET)}

<rect x="40" y="330" width="1200" height="130" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="360" fill="{INK}" font-size="15" font-weight="700">Dégradation honnête (CLAUDE.md §4)</text>
<text x="60" y="388" fill="{AMBER}" font-size="13">Coffre non configuré -> archivage NON tenté ; archived=false, aucune erreur.</text>
<text x="60" y="410" fill="{AMBER}" font-size="13">Coffre configuré mais PUT en échec -> archived=false ET erreur journalisée (jamais d'archivage feint).</text>
<text x="60" y="438" fill="{GREEN}" font-size="13">Testé contre un faux coffre local : SigV4 vérifiée, empreinte de charge = SHA-256(corps), octets relayés intègres, 5xx -> false.</text>

<text x="40" y="500" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · compliance/archive.ts · compliance.service.issue()</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "archive.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
