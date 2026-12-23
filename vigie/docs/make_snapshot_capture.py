#!/usr/bin/env python3
"""Génère docs/screenshots/snapshot.png : export probant de la posture
d'archivage du parc — GET /v1/platform/compliance/archival-snapshot. Collecte ->
canonicalisation -> scellement -> horodatage RFC 3161 -> archivage WORM. Preuve
datée, horodatée par un tiers et conservée. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B"


def box(x, y, w, h, title, lines, accent, tc=None):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+14}" y="{y+25}" fill="{tc or INK}" font-size="13.5" font-weight="700">{title}</text>'
    yy = y + 46
    for ln in lines:
        s += f'<text x="{x+14}" y="{yy}" fill="{SUB}" font-size="11" font-family="monospace">{ln}</text>'
        yy += 18
    return s


def arrow(x1, y, x2, color):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-11}" y2="{y}" stroke="{color}" stroke-width="2"/>'
            f'<path d="M {x2-11} {y-6} L {x2} {y} L {x2-11} {y+6} Z" fill="{color}"/>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="22" font-weight="700">Export probant de la posture d'archivage — scellé, horodaté, archivé</text>
<text x="40" y="72" fill="{CYAN}" font-size="13">GET /v1/platform/compliance/archival-snapshot · preuve datée par un tiers et conservée · mêmes primitives que le relevé</text>

{box(40, 98, 288, 150, "1 · Collecte", ["parc_archival_metrics()", "+ tenants non archivés", "generated_at = instant T"], CYAN)}
{box(352, 98, 288, 150, "2 · Canonicalisation + sceau", ["JSON déterministe (trié)", "empreinte sha256", "seal = HMAC(empreinte, clé)"], VIOLET)}
{box(664, 98, 288, 150, "3 · Horodatage RFC 3161", ["timestampDigest(empreinte)", "-> jeton .tsr (TSA)", "null si TSA absente (honnête)"], AMBER, AMBER)}
{box(976, 98, 264, 150, "4 · Archivage WORM", ["snapshots/&lt;empreinte&gt;/", "   snapshot.json + .tsr", "coffre S3 (client SigV4)"], GREEN, GREEN)}

{arrow(328, 173, 352, CYAN)}
{arrow(640, 173, 664, VIOLET)}
{arrow(952, 173, 976, AMBER)}

<rect x="40" y="276" width="1200" height="196" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="302" fill="{INK}" font-size="13.5" font-weight="700">Réponse (extrait)</text>
<text x="60" y="328" fill="{GREEN}" font-size="12" font-family="monospace">{{ "algorithm": "sha256 + hmac-sha256", "digest": "9f3a…c201", "seal": "7b02…11de",</text>
<text x="60" y="348" fill="{GREEN}" font-size="12" font-family="monospace">  "signed": true, "timestamped": true, "archived": true,</text>
<text x="60" y="368" fill="{SUB}" font-size="12" font-family="monospace">  "snapshot": {{ "generated_at": "2026-12-23T19:00:00Z",</text>
<text x="60" y="388" fill="{SUB}" font-size="12" font-family="monospace">    "metrics": {{ "tenants": 4, "issued": 3, "archived": 2, "unarchived": 1, "never_issued": 1, "issuances": 7 }},</text>
<text x="60" y="408" fill="{SUB}" font-size="12" font-family="monospace">    "unarchived_tenants": [ {{ "id": "a-111", "slug": "alpha", "last_signed": true }} ] }} }}</text>
<text x="60" y="444" fill="{AMBER}" font-size="12.5">Auditeur : recalcule l'empreinte depuis le JSON canonique, vérifie HMAC(empreinte, clé)==seal, et la date via openssl ts -verify.</text>

<text x="40" y="524" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · platform.service.archivalSnapshot() · compliance.timestampDigest() · compliance/archive.ts</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "snapshot.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
