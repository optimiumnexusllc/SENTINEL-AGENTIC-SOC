#!/usr/bin/env python3
"""Génère docs/screenshots/issueall.png : émission groupée sous leadership —
POST /v1/platform/compliance/issue-all ré-émet et archive les relevés non
archivés, exécuté par UNE seule réplique (verrou de leadership), rapport par
tenant, dégradation honnête. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER, RED = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B", "#EF4444"


def box(x, y, w, h, title, lines, accent, tc=None):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+16}" y="{y+26}" fill="{tc or INK}" font-size="14" font-weight="700">{title}</text>'
    yy = y + 48
    for ln in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{SUB}" font-size="11.5">{ln}</text>'
        yy += 19
    return s


def replica(x, y, label, leader):
    color = GREEN if leader else SUB
    s = f'<rect x="{x}" y="{y}" width="150" height="56" rx="8" fill="#0e1830" stroke="{color}"/>'
    s += f'<text x="{x+75}" y="{y+23}" fill="{INK}" font-size="12" text-anchor="middle" font-weight="700">{label}</text>'
    tag = "LEADER — exécute" if leader else "ran=false — s'abstient"
    s += f'<text x="{x+75}" y="{y+42}" fill="{color}" font-size="10.5" text-anchor="middle">{tag}</text>'
    return s


ROWS = [
    ("acme", "Non archivé", "ré-émis + archivé", GREEN),
    ("globex", "Jamais émis", "émis + archivé", GREEN),
    ("initech", "Archivé", "ignoré (déjà à l'abri)", SUB),
    ("umbrella", "Non archivé", "échec archivage -> consigné", AMBER),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="48" fill="{INK}" font-size="23" font-weight="700">Émission groupée sous leadership — ferme la boucle d'archivage</text>
<text x="40" y="74" fill="{CYAN}" font-size="13.5">POST /v1/platform/compliance/issue-all · une seule réplique exécute (verrou de leadership) · rapport par tenant · dégradation honnête</text>

{replica(40, 100, "api z-a", True)}
{replica(210, 100, "api z-b", False)}
{replica(380, 100, "api z-c", False)}
<text x="560" y="122" fill="{SUB}" font-size="11.5">withLeadership(advisory lock)</text>
<text x="560" y="140" fill="{SUB}" font-size="11.5">1 seule exécute ; les autres -> 409</text>

{box(40, 180, 490, 120, "Balayage du parc (leader)", ["liste les tenants (borné à 200)", "candidat = dernière émission NON archivée", "ré-émet : sceau -> horodatage -> INSERT registre -> archive S3", "déjà archivé -> ignoré (idempotent)"], CYAN)}
{box(560, 180, 680, 120, "Rapport par tenant", ["{ tenant, slug, skipped, issued, archived, error }", "totaux : candidates / issued / archived / failed", "une erreur par tenant est CONSIGNÉE, le balayage continue", "409 si le leadership est déjà détenu ailleurs"], AMBER, AMBER)}

<rect x="40" y="320" width="1200" height="182" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="346" fill="{INK}" font-size="13.5" font-weight="700">results[] — extrait</text>
<text x="60" y="368" fill="{SUB}" font-size="11.5" font-weight="700">tenant</text>
<text x="240" y="368" fill="{SUB}" font-size="11.5" font-weight="700">état avant</text>
<text x="480" y="368" fill="{SUB}" font-size="11.5" font-weight="700">action</text>
'''

ry = 390
for slug, before, action, color in ROWS:
    svg += f'<text x="60" y="{ry}" fill="{INK}" font-size="12.5">{slug}</text>'
    svg += f'<text x="240" y="{ry}" fill="{SUB}" font-size="12.5">{before}</text>'
    svg += f'<text x="480" y="{ry}" fill="{color}" font-size="12.5">{action}</text>'
    ry += 22

svg += f'''
<text x="60" y="490" fill="{GREEN}" font-size="12">Totaux : candidates=3 · issued=3 · archived=2 · failed=1  (umbrella : coffre injoignable, consigné, non masqué).</text>
<text x="40" y="534" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · platform.service.issueAll() · cluster.withLeadership() · portail : bouton « Émettre + archiver »</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "issueall.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
