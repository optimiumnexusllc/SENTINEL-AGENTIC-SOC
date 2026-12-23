#!/usr/bin/env python3
"""Génère docs/screenshots/batch.png : vérification EN LOT d'un export du coffre
— verify-archive-batch.sh parcourt relevés + snapshots mêlés, les vérifie tous
et produit un rapport d'audit + CSV. Une archive altérée rejette le lot. SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 540
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"

ROWS = [
    ("releve", "VÉRIFIÉE", "1986fafe3775", "2026-12-20T08:00Z", "export/r1", GREEN),
    ("releve", "VÉRIFIÉE", "be440aae009d", "2026-12-20T08:00Z", "export/r2", GREEN),
    ("snapshot", "VÉRIFIÉE", "906dd4672c1d", "2026-12-23T19:00Z", "export/s1", GREEN),
    ("snapshot", "REJETÉE", "f9a813a10815", "2026-12-23T19:00Z", "export/s2-bad", RED),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="48" fill="{INK}" font-size="23" font-weight="700">Vérification en lot d'un export du coffre — rapport d'audit</text>
<text x="40" y="74" fill="{CYAN}" font-size="13.5">verify-archive-batch.sh &lt;racine&gt; --key … --csv audit.csv · relevés + snapshots mêlés · openssl seul · une passe</text>

<rect x="40" y="96" width="1140" height="300" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="124" fill="{SUB}" font-size="12.5" font-family="monospace">TYPE</text>
<text x="210" y="124" fill="{SUB}" font-size="12.5" font-family="monospace">VERDICT</text>
<text x="380" y="124" fill="{SUB}" font-size="12.5" font-family="monospace">EMPREINTE</text>
<text x="590" y="124" fill="{SUB}" font-size="12.5" font-family="monospace">DATE</text>
<text x="860" y="124" fill="{SUB}" font-size="12.5" font-family="monospace">DOSSIER</text>
<line x1="60" y1="134" x2="1160" y2="134" stroke="#223049"/>
'''

y = 164
for kind, verdict, digest, date, folder, color in ROWS:
    svg += f'<text x="60" y="{y}" fill="{INK}" font-size="13" font-family="monospace">{kind}</text>'
    svg += f'<text x="210" y="{y}" fill="{color}" font-size="13" font-family="monospace" font-weight="700">{verdict}</text>'
    svg += f'<text x="380" y="{y}" fill="{CYAN}" font-size="13" font-family="monospace">{digest}</text>'
    svg += f'<text x="590" y="{y}" fill="{SUB}" font-size="13" font-family="monospace">{date}</text>'
    svg += f'<text x="860" y="{y}" fill="{SUB}" font-size="13" font-family="monospace">{folder}</text>'
    y += 40

svg += f'''
<line x1="60" y1="334" x2="1160" y2="334" stroke="#223049"/>
<text x="60" y="364" fill="{INK}" font-size="14" font-weight="700">Total : 4 archive(s) · vérifiées : 3 · rejetées : 1</text>
<text x="640" y="364" fill="{RED}" font-size="14" font-weight="700">LOT REJETÉ -> code 1</text>

<rect x="40" y="416" width="1140" height="78" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="444" fill="{GREEN}" font-size="13">Une seule archive altérée (sceau falsifié, s2-bad) fait échouer tout le lot : l'auditeur valide un export entier en une passe.</text>
<text x="60" y="468" fill="{AMBER}" font-size="13">Sortie CSV (type, verdict, empreinte, date, dossier) pour archivage de la preuve d'audit. Prouvé de bout en bout + smoke CI.</text>

<text x="40" y="524" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · scripts/verify-archive-batch.sh -> verify-archive.sh (relevé + snapshot)</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "batch.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
