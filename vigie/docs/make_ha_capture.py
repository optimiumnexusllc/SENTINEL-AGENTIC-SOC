#!/usr/bin/env python3
"""Génère docs/screenshots/ha.png : clustering & haute disponibilité de Vigie —
actif/actif (multi-zone) et actif/passif (inter-région), élection de leader par
verrou consultatif PostgreSQL, conscience de rôle via /v1/cluster/status.
SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 640
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER, RED = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B", "#EF4444"


def box(x, y, w, h, title, lines, accent, title_color=None):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+16}" y="{y+26}" fill="{title_color or INK}" font-size="14" font-weight="700">{title}</text>'
    yy = y + 48
    for ln in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{SUB}" font-size="11.5">{ln}</text>'
        yy += 19
    return s


def pod(x, y, label, color):
    return (f'<rect x="{x}" y="{y}" width="78" height="30" rx="6" fill="#0e1830" stroke="{color}"/>'
            f'<text x="{x+39}" y="{y+20}" fill="{INK}" font-size="11" text-anchor="middle">{label}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="48" fill="{INK}" font-size="23" font-weight="700">Clustering &amp; haute disponibilité — actif/actif et actif/passif</text>
<text x="40" y="74" fill="{CYAN}" font-size="13.5">Tier stateless sans SPOF · PostgreSQL CNPG (standby synchrone, RPO=0) · élection de leader par verrou consultatif · conscience de rôle</text>

<!-- ACTIF/ACTIF (gauche) -->
<rect x="40" y="96" width="590" height="250" rx="14" fill="none" stroke="{GREEN}" stroke-dasharray="4 3"/>
<text x="58" y="120" fill="{GREEN}" font-size="14" font-weight="700">ACTIF / ACTIF — région unique, multi-zone</text>
<text x="58" y="140" fill="{SUB}" font-size="11">Toutes les zones servent · répartition stricte (DoNotSchedule) · HPA 2→N</text>

{pod(58, 156, "api z-a", CYAN)}{pod(142, 156, "api z-b", CYAN)}{pod(226, 156, "api z-c", CYAN)}
{pod(58, 194, "portal", VIOLET)}{pod(142, 194, "regtimer", VIOLET)}
<text x="330" y="175" fill="{SUB}" font-size="11">LB interne (ClusterIP)</text>

{box(58, 236, 260, 96, "PostgreSQL CNPG (3 nœuds)", ["primaire -rw (écritures)", "2 standbys · 1 SYNCHRONE -> RPO=0", "-ro : lectures actif/actif"], CYAN)}
{box(332, 236, 286, 96, "Élection de leader", ["pg_try_advisory_xact_lock", "1 seule réplique fait le singleton", "libéré au COMMIT (pas de verrou fantôme)"], AMBER, AMBER)}

<!-- ACTIF/PASSIF (droite) -->
<rect x="650" y="96" width="590" height="250" rx="14" fill="none" stroke="{AMBER}" stroke-dasharray="4 3"/>
<text x="668" y="120" fill="{AMBER}" font-size="14" font-weight="700">ACTIF / PASSIF — inter-région</text>
<text x="668" y="140" fill="{SUB}" font-size="11">Région passive = cluster réplica (streaming) · répliques tièdes · promotion à la bascule</text>

{box(668, 156, 260, 110, "Région ACTIVE", ["API/portail servants", "PostgreSQL primaire -rw", "node_role = primary"], GREEN, GREEN)}
{box(960, 156, 270, 110, "Région PASSIVE", ["API/portail tièdes (warm)", "PostgreSQL mode RÉPLICA (lecture seule)", "node_role = standby (in_recovery)"], SUB)}

<line x1="928" y1="210" x2="960" y2="210" stroke="{AMBER}" stroke-width="2"/>
<path d="M 948 204 L 960 210 L 948 216 Z" fill="{AMBER}"/>
<text x="944" y="200" fill="{SUB}" font-size="10" text-anchor="middle">stream</text>

<rect x="668" y="278" width="562" height="54" rx="10" fill="{PANEL}" stroke="#223049"/>
<text x="684" y="300" fill="{INK}" font-size="12.5" font-weight="700">Bascule (RUNBOOK §9)</text>
<text x="684" y="320" fill="{SUB}" font-size="11.5">kubectl cnpg promote -> monter les répliques -> LB global -> node_role=primary. RPO=0 intra-région, RTO quelques min inter-région.</text>

<!-- bandeau conscience de rôle -->
<rect x="40" y="366" width="1200" height="100" rx="12" fill="{PANEL}" stroke="{CYAN}"/>
<text x="60" y="392" fill="{INK}" font-size="14" font-weight="700">GET /v1/cluster/status — conscience de rôle (admin / plateforme)</text>
<text x="60" y="416" fill="{GREEN}" font-size="12" font-family="monospace">{{ "instance":"vigie-api-7c…", "node_role":"primary", "in_recovery":false,</text>
<text x="60" y="436" fill="{GREEN}" font-size="12" font-family="monospace">   "read_replicas":true, "leadership_capable":true, "at":"2026-12-23T…" }}</text>
<text x="760" y="426" fill="{SUB}" font-size="12">Région passive -&gt; node_role=standby (supervision sans ambiguïté).</text>

<!-- bandeau garanties -->
<rect x="40" y="482" width="1200" height="92" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="508" fill="{INK}" font-size="13.5" font-weight="700">Garanties</text>
<text x="60" y="532" fill="{GREEN}" font-size="12.5">Pas de SPOF (≥2 répliques, PDB, anti-affinité) · RPO=0 (standby synchrone) · lectures montées en charge (-ro) · singleton exécuté une seule fois.</text>
<text x="60" y="554" fill="{CYAN}" font-size="12.5">3 overlays (prod, active-active, active-passive) rendus et validés par schéma (kubeconform + CRD CNPG) + invariants validate_ha.py en CI.</text>

<text x="40" y="602" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · apps/api/src/cluster · apps/api/src/db/db.service.ts · deploy/kustomize/overlays/*</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "ha.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
