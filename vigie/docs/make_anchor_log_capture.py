#!/usr/bin/env python3
"""Génère docs/screenshots/anchor-log.png : historique des ancrages — table
append-only anchor_log, endpoint /export-log/anchors, « dernier ancrage » au portail.
SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER = "#22D3EE", "#22C55E", "#F59E0B"
MONO = "DejaVu Sans Mono,monospace"

rows = [
    ("2026-12-24 12:00", "abc123…", "archivé", GREEN, "anchors/abc123/head.json"),
    ("2026-12-24 02:29", "abc123…", "archivé", GREEN, "anchors/abc123/head.json"),
    ("2026-12-23 02:29", "9f12ab…", "NON archivé", AMBER, "(coffre non configuré)"),
]
tr = ""
yy = 316
for at, h, st, c, key in rows:
    tr += f'<text x="70" y="{yy}" fill="{SUB}" font-size="11.5" font-family="{MONO}">{at}</text>'
    tr += f'<text x="260" y="{yy}" fill="{INK}" font-size="11.5" font-family="{MONO}">{h}</text>'
    tr += f'<text x="400" y="{yy}" fill="{c}" font-size="11.5" font-family="{MONO}">{st}</text>'
    tr += f'<text x="600" y="{yy}" fill="{SUB}" font-size="11.5" font-family="{MONO}">{key}</text>'
    yy += 24

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">Historique des ancrages — voir que l'ancrage tourne bien</text>
<text x="40" y="70" fill="{CYAN}" font-size="13">Table append-only anchor_log · chaque tentative tracée (aboutie ou non) · GET /platform/compliance/export-log/anchors</text>

<rect x="40" y="96" width="560" height="150" rx="12" fill="{PANEL}" stroke="{CYAN}"/>
<text x="60" y="124" fill="{INK}" font-size="13" font-weight="700">Table anchor_log (globale, append-only)</text>
<text x="60" y="150" fill="{SUB}" font-size="11.5" font-family="{MONO}">head_hash, archived, object_key,</text>
<text x="60" y="169" fill="{SUB}" font-size="11.5" font-family="{MONO}">signed, timestamped, at</text>
<text x="60" y="196" fill="{GREEN}" font-size="11.5" font-family="{MONO}">GRANT SELECT,INSERT · REVOKE UPDATE,DELETE</text>
<text x="60" y="215" fill="{SUB}" font-size="11.5" font-family="{MONO}">contrôle RLS 10 (append-only prouvé)</text>

<rect x="620" y="96" width="560" height="150" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="640" y="124" fill="{INK}" font-size="13" font-weight="700">Portail /platform</text>
<text x="640" y="150" fill="{SUB}" font-size="12">Intégrité de la piste d'audit :</text>
<text x="640" y="174" fill="{GREEN}" font-size="12">Dernier ancrage : 2026-12-24 12:00</text>
<text x="640" y="194" fill="{GREEN}" font-size="12">— archivé (anchors/abc123/head.json)</text>
<text x="640" y="220" fill="{SUB}" font-size="12">Rafraîchi après « Ancrer maintenant ».</text>

<rect x="40" y="270" width="1140" height="118" rx="12" fill="#06101d" stroke="#223049"/>
<text x="70" y="292" fill="{INK}" font-size="12" font-weight="700" font-family="{MONO}">at                head_hash   statut        objet</text>
{tr}

<rect x="40" y="406" width="1140" height="86" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="60" y="432" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ RLS 10/10 · API 176 (anchor + historique) · portail 113 · OpenAPI à jour</text>
<text x="60" y="454" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ e2e : après ancrage, /anchors renvoie l'événement (archived=false sans coffre)</text>
<text x="60" y="476" fill="{SUB}" font-size="12">L'opérateur constate d'un coup d'œil que l'ancrage planifié (CronJob) et à la demande fonctionnent.</text>

<text x="40" y="504" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · historique des ancrages (anchor_log) · complète bouton + CronJob + sonde + verify-anchor.sh</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "anchor-log.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
