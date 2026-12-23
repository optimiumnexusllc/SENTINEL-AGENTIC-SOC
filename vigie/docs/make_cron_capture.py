#!/usr/bin/env python3
"""Génère docs/screenshots/cron.png : émission groupée PLANIFIÉE (archivage
continu) — CronJob (toutes les 6 h) -> runner (jeton machine) -> issue-all sous
leadership. Exécution unique garantie deux fois. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 470
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B"


def box(x, y, w, h, title, lines, accent):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+16}" y="{y+26}" fill="{INK}" font-size="14" font-weight="700">{title}</text>'
    yy = y + 48
    for ln in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{SUB}" font-size="11.5">{ln}</text>'
        yy += 19
    return s


def arrow(x1, y, x2, label, color):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-12}" y2="{y}" stroke="{color}" stroke-width="2"/>'
            f'<path d="M {x2-12} {y-6} L {x2} {y} L {x2-12} {y+6} Z" fill="{color}"/>'
            f'<text x="{(x1+x2)//2}" y="{y-10}" fill="{SUB}" font-size="11" text-anchor="middle">{label}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="48" fill="{INK}" font-size="23" font-weight="700">Émission groupée planifiée — archivage continu et automatique</text>
<text x="40" y="74" fill="{CYAN}" font-size="13.5">CronJob (toutes les 6 h) -> runner (jeton machine) -> issue-all · exécution unique garantie DEUX fois · aucun échec masqué</text>

{box(40, 110, 270, 150, "1 · CronJob", ["schedule: 41 */6 * * *", "concurrencyPolicy: Forbid", "(pas de Jobs qui se chevauchent)", "script monté via ConfigMap"], CYAN)}
{box(385, 110, 300, 150, "2 · Runner (Node, 0 dépendance)", ["jeton machine Keycloak", "(client_credentials, rôle platform)", "secrets via OpenBao", "POST /v1/platform/.../issue-all"], VIOLET)}
{box(760, 110, 300, 150, "3 · API sous leadership", ["withLeadership (advisory lock)", "1 seule exécution en actif/actif", "409 -> no-op (exit 0)", "re-émet + archive les manquants"], GREEN)}

{arrow(310, 185, 385, "exécute", CYAN)}
{arrow(685, 185, 760, "POST", VIOLET)}

<rect x="40" y="290" width="1020" height="130" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="316" fill="{INK}" font-size="14" font-weight="700">Garanties</text>
<text x="60" y="342" fill="{GREEN}" font-size="12.5">Exécution unique DEUX fois : Forbid (niveau Job) + leadership (niveau API). Aucune double émission, même multi-répliques.</text>
<text x="60" y="364" fill="{AMBER}" font-size="12.5">Dégradation honnête : jeton/API en échec -> code de sortie ≠ 0 (Job en échec, visible) ; 409 (déjà en cours) -> no-op légitime.</text>
<text x="60" y="390" fill="{CYAN}" font-size="12.5">Logique dans un script unique testé (4 cas : succès, no-op 409, échec jeton, variable manquante) — source montée telle quelle.</text>

<rect x="1080" y="290" width="160" height="130" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="1160" y="330" fill="{SUB}" font-size="11" text-anchor="middle">CADENCE</text>
<text x="1160" y="366" fill="{GREEN}" font-size="30" font-weight="800" text-anchor="middle">/6h</text>
<text x="1160" y="392" fill="{SUB}" font-size="10.5" text-anchor="middle">+ manuel kubectl</text>

<text x="40" y="452" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · deploy/kustomize/base/issue-all-cronjob.yaml · jobs/issue-all-runner.mjs · RUNBOOK §10</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "cron.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
