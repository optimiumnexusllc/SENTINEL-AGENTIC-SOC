#!/usr/bin/env python3
"""Génère docs/screenshots/snapshot.png : export probant scellé de la posture
d'archivage du parc — GET /v1/platform/compliance/archival-snapshot. Métriques
agrégées + tenants non archivés, canonicalisés puis scellés (empreinte + HMAC).
Preuve datée pour un auditeur. SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 560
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


def arrow(x1, y, x2, label, color):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-12}" y2="{y}" stroke="{color}" stroke-width="2"/>'
            f'<path d="M {x2-12} {y-6} L {x2} {y} L {x2-12} {y+6} Z" fill="{color}"/>'
            f'<text x="{(x1+x2)//2}" y="{y-10}" fill="{SUB}" font-size="11" text-anchor="middle">{label}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="48" fill="{INK}" font-size="23" font-weight="700">Export probant scellé — posture d'archivage du parc à un instant T</text>
<text x="40" y="74" fill="{CYAN}" font-size="13.5">GET /v1/platform/compliance/archival-snapshot · canonicalisé puis scellé (empreinte + HMAC) · preuve datée pour l'auditeur</text>

{box(40, 104, 360, 150, "1 · Collecte", ["parc_archival_metrics() (comptes)", "+ tenants non archivés (id, slug,", "   dernière émission, signé, horodaté)", "generated_at = instant T"], CYAN)}
{box(430, 104, 360, 150, "2 · Canonicalisation", ["clés ordonnées, tenants triés", "JSON déterministe", "-> empreinte sha256 reproductible", "(ordre de la source indifférent)"], VIOLET)}
{box(820, 104, 360, 150, "3 · Scellement", ["seal = HMAC-sha256(empreinte, clé)", "clé via OpenBao", "sceau null si non configurée", "en-têtes X-Content-Digest / -Seal"], GREEN)}

{arrow(400, 179, 430, "", CYAN)}
{arrow(790, 179, 820, "", VIOLET)}

<rect x="40" y="284" width="1140" height="200" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="310" fill="{INK}" font-size="13.5" font-weight="700">Réponse (extrait)</text>
<text x="60" y="336" fill="{GREEN}" font-size="12" font-family="monospace">{{ "algorithm": "sha256 + hmac-sha256",</text>
<text x="60" y="356" fill="{GREEN}" font-size="12" font-family="monospace">  "digest": "9f3a…c201",  "seal": "7b02…11de",  "signed": true,</text>
<text x="60" y="376" fill="{SUB}" font-size="12" font-family="monospace">  "snapshot": {{ "generated_at": "2026-12-23T19:00:00Z",</text>
<text x="60" y="396" fill="{SUB}" font-size="12" font-family="monospace">    "metrics": {{ "tenants": 4, "issued": 3, "archived": 2, "unarchived": 1, "never_issued": 1, "issuances": 7 }},</text>
<text x="60" y="416" fill="{SUB}" font-size="12" font-family="monospace">    "unarchived_tenants": [ {{ "id": "a-111", "slug": "alpha", "last_issued_at": "…", "last_signed": true }} ] }} }}</text>
<text x="60" y="456" fill="{AMBER}" font-size="12.5">Un auditeur recalcule l'empreinte depuis le JSON canonique et vérifie HMAC(empreinte, clé) == seal : preuve datée infalsifiable.</text>

<text x="40" y="524" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · platform.service.archivalSnapshot() · snapshot.canonicalSnapshot() · mêmes primitives que le relevé</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "snapshot.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
