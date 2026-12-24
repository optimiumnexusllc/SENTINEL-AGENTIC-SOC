#!/usr/bin/env python3
"""Génère docs/screenshots/anchor-freshness.png : fraîcheur d'ancrage — métrique
vigie_anchor_last_success_timestamp_seconds + alerte d'obsolescence (CronJob arrêté
silencieusement). SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 470
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, title, lines, accent):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+16}" y="{y+26}" fill="{INK}" font-size="13" font-weight="700">{title}</text>'
    yy = y + 50
    for col, ln in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{col}" font-size="11.5" font-family="{MONO}">{ln}</text>'
        yy += 19
    return s


def arrow(x1, x2, y, label):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-10}" y2="{y}" stroke="{CYAN}" stroke-width="2"/>'
            f'<polygon points="{x2-10},{y-5} {x2},{y} {x2-10},{y+5}" fill="{CYAN}"/>'
            f'<text x="{(x1+x2)/2}" y="{y-10}" fill="{CYAN}" font-size="10" text-anchor="middle">{label}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">Fraîcheur d'ancrage — détecter un CronJob arrêté SILENCIEUSEMENT</text>
<text x="40" y="70" fill="{CYAN}" font-size="13">Un Job qui ne tourne plus n'échoue pas : seule la FRAÎCHEUR du dernier ancrage le révèle · exposée à Prometheus</text>

{box(40, 100, 360, 150, "/metrics (public, agrégé)", [(GREEN, "vigie_anchor_last_success_"), (GREEN, "  timestamp_seconds"), (SUB, "= max(at) WHERE archived"), (SUB, "0 si aucun ancrage réussi")], GREEN)}
{arrow(400, 450, 175, "scrape")}
{box(450, 100, 360, 150, "PrometheusRule", [(INK, "VigieAncrageObsolete"), (SUB, "time() - last > 172800 (48h)"), (SUB, "and last > 0"), (AMBER, "severity: warning · for 1h")], AMBER)}
{arrow(810, 860, 175, "alerte")}
{box(860, 100, 320, 150, "Opérateur", [(SUB, "« ancrage obsolète »"), (SUB, "-> vérifier CronJob"), (SUB, "vigie-anchor + coffre"), (SUB, "historique /anchors")], CYAN)}

<rect x="40" y="280" width="1140" height="110" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="60" y="308" fill="{INK}" font-size="14" font-weight="700">Preuve</text>
<text x="60" y="334" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ metrics.ts pur : +2 tests (horodatage d'ancrage, 0 par défaut rétro-compatible) -> API 178</text>
<text x="60" y="356" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ overlays 28 ressources kubeconform-valides · smoke CI : alerte présente dans les 3 topologies</text>
<text x="60" y="378" fill="{SUB}" font-size="12">Complète VigieAncrageEchoue (Job en échec) : l'échoue ET l'obsolescence silencieuse sont couverts.</text>

<text x="40" y="430" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · fraîcheur d'ancrage · la garantie anti-réécriture ne se périme plus en silence</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "anchor-freshness.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
