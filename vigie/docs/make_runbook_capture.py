#!/usr/bin/env python3
"""Génère docs/screenshots/runbook.png : runbook d'exploitation — procédures
reliées aux artefacts livrés, références vérifiées en CI. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 680
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN = "#22D3EE", "#7C3AED", "#22C55E"

ROWS = [
    ("1 · Reprise après sinistre", "deploy/dr/dr-drill.sh · CloudNativePG", GREEN),
    ("2 · Chaîne d'approvisionnement", "scripts/verify-binary.sh · Kyverno (SLSA+SBOM)", CYAN),
    ("3 · Réponse SOAR (4-eyes)", "POST /v1/playbook-runs/{id}/actions/.../approve", VIOLET),
    ("4 · Échéances réglementaires", "GET /v1/incidents/deadlines · /v1/platform/compliance", CYAN),
    ("5 · Purge idempotence", "purge_ingest_receipts · CronJob quotidien", GREEN),
    ("6 · Migration Wazuh", "packages/wazuh-migrate/bin/cli.ts", VIOLET),
    ("7 · Valider avant déploiement", "validate_manifests / _ha / _policy · RLS", CYAN),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="52" fill="{INK}" font-size="24" font-weight="700">Runbook d'exploitation — procédures ↔ artefacts livrés</text>
<text x="40" y="80" fill="{CYAN}" font-size="14">Chaque chemin et endpoint cité existe réellement · anti-rot vérifié en CI (validate_runbook.py)</text>
'''

y = 118
for title, ref, accent in ROWS:
    svg += f'<rect x="40" y="{y}" width="1200" height="60" rx="10" fill="{PANEL}" stroke="#223049"/>'
    svg += f'<rect x="40" y="{y}" width="4" height="60" rx="2" fill="{accent}"/>'
    svg += f'<text x="64" y="{y+26}" fill="{INK}" font-size="16" font-weight="700">{title}</text>'
    svg += f'<text x="64" y="{y+48}" fill="{SUB}" font-size="13" font-family="monospace">{ref}</text>'
    y += 68

svg += f'''
<text x="40" y="{y+30}" fill="{GREEN}" font-size="13">Une référence cassée fait échouer la CI — le runbook ne peut pas mentir.</text>
<text x="40" y="664" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · docs/RUNBOOK.md</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "runbook.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
