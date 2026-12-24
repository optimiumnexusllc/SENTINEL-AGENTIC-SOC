#!/usr/bin/env python3
"""Génère docs/screenshots/entrypoints.png : points d'entrée insensibles au bit
exécutable (make install / preflight) — fin du 'command not found' quel que soit
l'état du clone. SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"
MONO = "DejaVu Sans Mono,monospace"


def card(x, y, w, h, title, accent, lines):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="#06101d" stroke="{accent}"/>'
    s += f'<text x="{x+16}" y="{y+26}" fill="{INK}" font-size="13" font-weight="700">{title}</text>'
    yy = y + 52
    for col, txt in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{col}" font-size="11.5" font-family="{MONO}">{txt}</text>'
        yy += 21
    return s


cause = [
    (INK, "$ sudo ./bootstrap.sh"),
    (RED, "sudo: ./bootstrap.sh: command not found"),
    (SUB, ""),
    (SUB, "Cause : clone ANCIEN (installer v4.38.2)"),
    (SUB, "ou bit +x dépouillé (ZIP, partage réseau)."),
    (SUB, "Le bit +x est versionné depuis v4.38.3."),
]
fixes = [
    (GREEN, "git pull                     # clone à jour"),
    (SUB, ""),
    (GREEN, "sudo make install            # insensible au bit"),
    (GREEN, "sudo make preflight          # diagnostic hôte"),
    (GREEN, "sudo bash ./bootstrap.sh     # équivalent direct"),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">Points d'entrée insensibles au bit exécutable — fin du « command not found »</text>
<text x="40" y="70" fill="{CYAN}" font-size="13">Le Makefile appelle « bash ./bootstrap.sh » : make install / preflight marchent même sur un clone sans bit +x.</text>

{card(40, 96, 560, 180, "Symptôme (clone ancien / ZIP)", RED, cause)}
{card(620, 96, 560, 180, "Points d'entrée robustes", GREEN, fixes)}

<rect x="40" y="300" width="1140" height="180" rx="12" fill="{PANEL}" stroke="{CYAN}"/>
<text x="60" y="330" fill="{INK}" font-size="14" font-weight="700">Cibles make (make help)</text>
<text x="60" y="358" fill="{CYAN}" font-size="12" font-family="{MONO}">install / deploy   déploie la plateforme (sudo)       preflight   diagnostic hôte lecture seule (sudo)</text>
<text x="60" y="380" fill="{CYAN}" font-size="12" font-family="{MONO}">dry-run           plan sans modification (sudo)       check       lint + heredocs + tests unitaires</text>
<text x="60" y="402" fill="{CYAN}" font-size="12" font-family="{MONO}">test              tests unitaires shell               lint        bash -n + shellcheck -S error</text>
<text x="60" y="438" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ CI : make install/deploy/preflight/dry-run vérifiés exec-bit-proof · make test = 115 tests verts (41 shell + 74 Python)</text>
<text x="60" y="462" fill="{SUB}" font-size="12">Correctif du Makefile : deploy/dry-run n'appellent plus « ./bootstrap.sh » (qui échouait sans bit +x).</text>

<text x="40" y="504" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — SENTINEL-AGENTIC-SOC v4.38.9 · make install · make preflight · make test (115 tests)</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "entrypoints.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
