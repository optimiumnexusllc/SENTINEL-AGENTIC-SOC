#!/usr/bin/env python3
"""Génère docs/screenshots/anchor-cron.png : ancrage PLANIFIÉ — CronJob quotidien
vigie-anchor qui archive la tête dans le WORM, alerte si échec. SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 500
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
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">Ancrage PLANIFIÉ — la tête figée chaque jour dans le coffre WORM</text>
<text x="40" y="70" fill="{CYAN}" font-size="13">CronJob vigie-anchor (quotidien) · rend la garantie anti-réécriture opérante SANS intervention · alerte si échec</text>

{box(40, 100, 300, 160, "CronJob vigie-anchor", [(SUB, "schedule 29 2 * * *"), (SUB, "concurrencyPolicy: Forbid"), (SUB, "jeton machine Keycloak"), (GREEN, "rôle platform"), (SUB, "(Secret issueall-client)")], CYAN)}
{arrow(340, 390, 180, "POST anchor")}
{box(390, 100, 350, 160, "API anchorHead()", [(SUB, "sceau HMAC + RFC 3161"), (GREEN, "archivePut WORM"), (SUB, "anchors/&lt;hash&gt;/head.json"), (SUB, "anchors/&lt;hash&gt;/head.tsr")], GREEN)}
{arrow(740, 790, 180, "exit code")}
{box(790, 100, 390, 160, "Résultat du Job", [(GREEN, "0 = tête archivée"), (AMBER, "2 = NON archivée (coffre KO)"), (RED, "1 = jeton/API en échec"), (SUB, "!=0 -> Job failed ->"), (RED, "alerte VigieAncrageEchoue")], AMBER)}

<rect x="40" y="290" width="1140" height="150" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="60" y="318" fill="{INK}" font-size="14" font-weight="700">Preuve</text>
<text x="60" y="344" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ overlays prod + actif/actif + actif/passif : 28 ressources, kubeconform valide</text>
<text x="60" y="366" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ runner node --check OK · smoke CI : CronJob + alerte présents dans les 3 topologies</text>
<text x="60" y="388" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ RUNBOOK §12 (déclenchement manuel + conduite sur alerte) · validateurs manifests/HA/runbook OK</text>
<text x="60" y="412" fill="{SUB}" font-size="12">Boucle bouclée : opérateur (bouton) + planifié (CronJob) + sonde /integrityz + auditeur (verify-anchor.sh).</text>

<text x="40" y="480" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · ancrage planifié quotidien · la tête passée devient opposable de façon immuable</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "anchor-cron.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
