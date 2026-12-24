#!/usr/bin/env python3
"""Génère docs/screenshots/portal-export.png : panneau d'intégrité du portail avec
export du bundle d'audit en un clic (+ head.json + Ancrer maintenant). SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER = "#22D3EE", "#22C55E", "#F59E0B"

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">Portail — produire le bundle d'audit en un clic</text>
<text x="40" y="70" fill="{CYAN}" font-size="13">Panneau « Intégrité de la piste d'audit » : l'opérateur exporte le bundle auditeur sans CLI (BFF -&gt; API, flux tar.gz)</text>

<rect x="40" y="96" width="1140" height="330" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="62" y="128" fill="{INK}" font-size="16" font-weight="700">Intégrité de la piste d'audit</text>
<rect x="62" y="146" width="1096" height="40" rx="8" fill="#0e2a1a" stroke="{GREEN}"/>
<text x="80" y="171" fill="{GREEN}" font-size="13" font-weight="700">✓ Chaîne intègre : 128/128 maillon(s) vérifié(s).</text>

<text x="62" y="214" fill="{SUB}" font-size="12">Tête de chaîne : 0123456789abcdef…   ·   Entrées : 128   ·   Sceau HMAC : présent   ·   Horodatage : obtenu</text>
<text x="62" y="238" fill="{SUB}" font-size="12">Dernier ancrage : 2026-12-24 12:00 — archivé (anchors/abc123/head.json)</text>

<rect x="62" y="262" width="320" height="34" rx="8" fill="#0e2230" stroke="{CYAN}"/>
<text x="78" y="284" fill="{CYAN}" font-size="12.5">⭳ Télécharger head.json à ancrer</text>

<rect x="62" y="306" width="320" height="34" rx="8" fill="#111a2e" stroke="{AMBER}"/>
<text x="78" y="328" fill="{AMBER}" font-size="12.5">⟳ Ancrer maintenant (coffre WORM)</text>

<rect x="62" y="350" width="420" height="40" rx="8" fill="#0e2230" stroke="{GREEN}"/>
<text x="78" y="375" fill="{GREEN}" font-size="13" font-weight="700">⭳ Exporter le bundle d'audit (tar.gz)</text>
<text x="500" y="375" fill="{SUB}" font-size="11.5">relevés + snapshot + anchors.json + VERIFY.md</text>

<text x="62" y="410" fill="{SUB}" font-size="12">Le bundle se vérifie hors ligne, sans Vigie (openssl/POSIX). Dégradation honnête : 502 si rôle/API indisponible.</text>

<rect x="40" y="446" width="1140" height="40" rx="10" fill="#06101d" stroke="{GREEN}"/>
<text x="60" y="471" fill="{GREEN}" font-size="12" font-family="DejaVu Sans Mono,monospace">✓ portail 114 (getter fetchArchiveExport + lien) · BFF streaming · aucun changement API · hooks TS propres</text>

<text x="40" y="508" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · export du bundle d'audit au portail · l'opérateur n'a plus besoin de la CLI</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "portal-export.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
