#!/usr/bin/env python3
"""Génère docs/screenshots/probe.png : sonde d'intégrité automatique —
/integrityz (fail-closed) -> CronJob horaire -> PrometheusRule -> alerte. SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"


def box(x, y, w, h, title, lines, accent):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+16}" y="{y+26}" fill="{INK}" font-size="13.5" font-weight="700">{title}</text>'
    yy = y + 50
    for ln in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{SUB}" font-size="11.5" font-family="monospace">{ln}</text>'
        yy += 19
    return s


def arrow(x1, x2, y, label):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-10}" y2="{y}" stroke="{CYAN}" stroke-width="2"/>'
            f'<polygon points="{x2-10},{y-5} {x2},{y} {x2-10},{y+5}" fill="{CYAN}"/>'
            f'<text x="{(x1+x2)/2}" y="{y-10}" fill="{CYAN}" font-size="10.5" text-anchor="middle">{label}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="22" font-weight="700">Sonde d'intégrité automatique du registre des exports</text>
<text x="40" y="72" fill="{CYAN}" font-size="13">/integrityz (fail-closed) → CronJob horaire → PrometheusRule → alerte critique · plus besoin d'un regard sur le portail</text>

{box(40, 110, 260, 150, "API /integrityz", ["route PUBLIQUE (hors /v1)", "verifyExportLog()", "200 = chaîne intègre", "503 = rompue OU", "      invérifiable", "divulgation minimale"], GREEN)}
{arrow(300, 350, 185, "curl --fail")}
{box(350, 110, 260, 150, "CronJob (horaire)", ["vigie-integrity-check", "curl --fail /integrityz", "503 -> code sortie != 0", "-> Job en échec", "concurrencyPolicy:", "  Forbid"], CYAN)}
{arrow(610, 660, 185, "kube_job_")}
{box(660, 110, 260, 150, "kube-state-metrics", ["kube_job_status_", "  failed", "{{job_name=~", '  "vigie-integrity', '   -check.*"}} > 0', "exposé à Prometheus"], AMBER)}
{arrow(920, 970, 185, "expr")}
{box(970, 110, 210, 150, "PrometheusRule", ["VigieRegistreRompu", "severity: critical", "for: 5m", "-> alerte opérateur"], RED)}

<rect x="40" y="300" width="1140" height="150" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="60" y="330" fill="{INK}" font-size="14" font-weight="700">Preuve (tests réels)</text>
<text x="60" y="362" fill="{GREEN}" font-size="12.5" font-family="monospace">✓ e2e : chaîne vide -> 200 {{status:ok}}  ·  entrée altérée -> 503  (API 174 tests)</text>
<text x="60" y="386" fill="{GREEN}" font-size="12.5" font-family="monospace">✓ overlays prod + actif/actif + actif/passif : 26 ressources, kubeconform valide</text>
<text x="60" y="410" fill="{GREEN}" font-size="12.5" font-family="monospace">✓ CI : sonde + alerte présentes dans les 3 topologies (anti-rot) · RUNBOOK §11</text>
<text x="60" y="434" fill="{SUB}" font-size="11.5">Fail-closed : on n'affirme « intègre » que si l'intégrité est confirmée ; sinon on alerte.</text>

<text x="40" y="480" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · supervision bouclée : portail (opérateur) + /integrityz (automatique) + verify-anchor.sh (auditeur)</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "probe.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
