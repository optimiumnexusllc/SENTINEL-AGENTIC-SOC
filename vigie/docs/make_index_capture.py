#!/usr/bin/env python3
"""Génère docs/screenshots/index.png : index d'export signé — INDEX.json scellé
(catalogue) embarqué dans l'archive + endpoint léger qui le renvoie sans générer
toute l'archive. Cataloguer un export sans l'ouvrir. SVG -> PNG."""
import os
import cairosvg

W, H = 1240, 540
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


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="22" font-weight="700">Index d'export signé — cataloguer un export sans l'ouvrir</text>
<text x="40" y="72" fill="{CYAN}" font-size="13">INDEX.json scellé (empreinte + HMAC) · embarqué dans l'archive ET servi en aperçu léger</text>

{box(40, 96, 560, 170, "APERÇU LÉGER (sans générer l'archive)", ["GET /platform/compliance/archive-export/index", "{ reports, tenants[], has_snapshot,", "  snapshot_digest, manifest_digest: null,", "  index_digest, seal, signed }", "-> cataloguer / indexer sans télécharger"], CYAN)}
{box(640, 96, 560, 170, "INDEX.json EMBARQUÉ (dans l'archive)", ["mêmes champs + manifest_digest renseigné", "manifest_digest == sha256(MANIFEST.json)", "-> chaîne : INDEX -> MANIFEST -> fichiers", "scellé (HMAC) comme le relevé", "(catalogue vérifiable de l'archive)"], GREEN, GREEN)}

<rect x="40" y="296" width="1160" height="140" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="324" fill="{INK}" font-size="14" font-weight="700">Chaîne d'intégrité de l'export</text>
<text x="60" y="354" fill="{GREEN}" font-size="13" font-family="monospace">INDEX.json  --(manifest_digest = sha256)-->  MANIFEST.json  --(sha256 par fichier)-->  releve.pdf / snapshot.json</text>
<text x="60" y="384" fill="{AMBER}" font-size="12.5">Chaque maillon est scellé (HMAC) ; l'index permet à un système d'archivage de référencer l'export par son empreinte.</text>
<text x="60" y="410" fill="{CYAN}" font-size="12.5">Prouvé : e2e vérifie le sceau de l'index ET manifest_digest == sha256(MANIFEST.json) sur l'archive téléchargée.</text>

<text x="40" y="500" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · platform.service.archiveIndex() · platform/export-index.ts (pur, scellé)</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "index.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
