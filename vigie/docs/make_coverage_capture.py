#!/usr/bin/env python3
"""Génère docs/screenshots/anchor-coverage.png : vérificateur de COUVERTURE
d'ancrage côté auditeur (sans Vigie ni jq) — pas de trou > seuil, dernier frais,
sealed/timestamped en strict. SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"
MONO = "DejaVu Sans Mono,monospace"


def term(x, y, w, h, title, accent, lines):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="#06101d" stroke="{accent}"/>'
    s += f'<rect x="{x}" y="{y}" width="{w}" height="30" rx="12" fill="{PANEL}"/>'
    s += f'<rect x="{x}" y="{y+16}" width="{w}" height="14" fill="{PANEL}"/>'
    for i, c in enumerate(("#ff5f56", "#ffbd2e", "#27c93f")):
        s += f'<circle cx="{x+18+i*18}" cy="{y+15}" r="5" fill="{c}"/>'
    s += f'<text x="{x+w/2}" y="{y+20}" fill="{SUB}" font-size="12" text-anchor="middle" font-family="{MONO}">{title}</text>'
    yy = y + 52
    for col, txt in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{col}" font-size="11.5" font-family="{MONO}">{txt}</text>'
        yy += 20
    return s


ok = [
    (INK, "$ verify-anchor-coverage.sh \\"),
    (INK, "    anchors.json --max-gap-hours 48 --strict"),
    (SUB, "ancrages : 3 total, 3 réussis ; trou max 48 h"),
    (SUB, "trou max entre ancrages : 24 h"),
    (SUB, "fraîcheur (depuis le dernier) : 9 h"),
    (GREEN, "COUVERTURE VÉRIFIÉE : régulier et frais"),
    (GREEN, "exit 0"),
]
ko = [
    (INK, "$ verify-anchor-coverage.sh anchors.json"),
    (SUB, "ancrages : 2 total, 2 réussis ; trou max 48 h"),
    (AMBER, "trou max entre ancrages : 96 h"),
    (AMBER, "  trou entre deux ancrages > 48 h"),
    (RED, "COUVERTURE REJETÉE"),
    (SUB, "(idem si dernier ancrage > 48 h,"),
    (RED, " exit 1  ou si aucun ancrage réussi)"),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">Vérificateur de couverture d'ancrage — côté auditeur, sans Vigie ni jq</text>
<text x="40" y="70" fill="{CYAN}" font-size="13">À partir de l'export /export-log/anchors : au moins un ancrage réussi, aucun trou > seuil, dernier frais (POSIX + date)</text>

<text x="60" y="104" fill="{GREEN}" font-size="14" font-weight="700">Couverture régulière</text>
{term(40, 116, 560, 190, "verify-anchor-coverage", GREEN, ok)}

<text x="640" y="104" fill="{AMBER}" font-size="14" font-weight="700">Trou / obsolescence</text>
{term(620, 116, 560, 190, "verify-anchor-coverage", AMBER, ko)}

<rect x="40" y="330" width="1140" height="150" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="60" y="358" fill="{INK}" font-size="14" font-weight="700">Preuve</text>
<text x="60" y="384" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ test-anchor-coverage.sh : 6/6 (OK, trou>48h, obsolète, aucun réussi, strict on/off) — horloge figée</text>
<text x="60" y="406" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ shellcheck -S warning propre · smoke CI · RUNBOOK §12</text>
<text x="60" y="428" fill="{SUB}" font-size="12">Parsing JSON sans jq (grep/sed) ; booléens testés par champ (pas de faux positif via un autre true).</text>
<text x="60" y="450" fill="{SUB}" font-size="12">Complète verify-anchor.sh (UNE ancre) : ici c'est la COUVERTURE dans le temps qui est prouvée.</text>

<text x="40" y="504" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · couverture d'ancrage côté auditeur · 5e front de la supervision d'intégrité</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "anchor-coverage.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
