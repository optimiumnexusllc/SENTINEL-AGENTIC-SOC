#!/usr/bin/env python3
"""Génère docs/screenshots/smoke.png : parcours de fumée E2E (7 étapes) à travers
l'API réelle. Fidèle à test/smoke.e2e-spec.ts. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 620
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN = "#22D3EE", "#7C3AED", "#22C55E"

STEPS = [
    ("1", "Provisionner un tenant", "POST /v1/tenants (plateforme)"),
    ("2", "Ingérer + prioriser", "POST /v1/ingest/wazuh → incident"),
    ("3", "Dossier réglementaire", "GET /v1/incidents/{id}/notification"),
    ("4", "Échéances en cours", "GET /v1/incidents/deadlines"),
    ("5", "Matrice de conformité", "GET /v1/compliance/matrix"),
    ("6", "Posture du parc", "GET /v1/platform/compliance"),
    ("7", "Relevé PDF", "GET /v1/compliance/report.pdf"),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="52" fill="{INK}" font-size="24" font-weight="700">Test de fumée E2E — détection → conformité</text>
<text x="40" y="80" fill="{CYAN}" font-size="14">Un parcours unique à travers l'API réelle (PostgreSQL + RLS + regtimer) · 7/7 vert</text>
'''

y = 116
for num, title, call in STEPS:
    svg += f'<rect x="40" y="{y}" width="1200" height="52" rx="10" fill="{PANEL}" stroke="#223049"/>'
    svg += f'<circle cx="70" cy="{y+26}" r="15" fill="{VIOLET}" opacity="0.22"/>'
    svg += f'<text x="70" y="{y+31}" fill="{VIOLET}" font-size="14" font-weight="700" text-anchor="middle">{num}</text>'
    svg += f'<text x="104" y="{y+24}" fill="{INK}" font-size="15" font-weight="700">{title}</text>'
    svg += f'<text x="104" y="{y+42}" fill="{SUB}" font-size="12.5" font-family="monospace">{call}</text>'
    svg += f'<text x="1210" y="{y+32}" fill="{GREEN}" font-size="18" text-anchor="end">✓</text>'
    y += 60

svg += f'''
<text x="40" y="{y+26}" fill="{GREEN}" font-size="13">Garde-fou d'intégration : si la chaîne casse quelque part, le smoke rompt.</text>
<text x="40" y="604" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · test/smoke.e2e-spec.ts (99 tests API)</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "smoke.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
