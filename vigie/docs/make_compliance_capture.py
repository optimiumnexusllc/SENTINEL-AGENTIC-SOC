#!/usr/bin/env python3
"""Génère docs/screenshots/compliance.png : tableau de couverture conformité
(obligations UE citées -> preuves livrées et testées). Fidèle à
vigie/docs/COMPLIANCE-MATRIX.md. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 700
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN = "#22D3EE", "#7C3AED", "#22C55E"

ROWS = [
    ("NIS2 art. 21", "Gestion des risques, vuln., chaîne appro.", "Scoring §7 · SOAR · SBOM+Sigstore · RLS"),
    ("NIS2 art. 23", "Signalement 24 h / 72 h / 1 mois", "regtimer + dossier de notification horodaté"),
    ("RGPD art. 32", "Sécurité, CIA, restauration, tests", "RLS · chiffrement · CI (drill DR, tests)"),
    ("RGPD art. 33", "Violation à l'autorité ≤ 72 h + doc.", "regtimer · audit_log append-only"),
    ("DORA art. 19", "Incidents TIC majeurs (gabarits)", "regtimer (profil entité financière)"),
    ("CRA art. 14", "Vuln. exploitée 24 h / 72 h / 14 j", "regtimer (profil fabricant) · CTI/KEV"),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="52" fill="{INK}" font-size="24" font-weight="700">Conformité — matrice in‑produit (régimes dérivés du profil déclaré)</text>
<text x="40" y="80" fill="{CYAN}" font-size="14">GET /v1/compliance/matrix + vue portail · CRA · NIS2 · RGPD · DORA — échéances citées EUR‑Lex · testé</text>

<text x="60" y="128" fill="{SUB}" font-size="13" letter-spacing="1">OBLIGATION</text>
<text x="330" y="128" fill="{SUB}" font-size="13" letter-spacing="1">EXIGENCE (RÉSUMÉ)</text>
<text x="800" y="128" fill="{SUB}" font-size="13" letter-spacing="1">PREUVE VIGIE (chemin/test)</text>
<line x1="40" y1="140" x2="1240" y2="140" stroke="#223049"/>
'''

y = 184
for art, req, proof in ROWS:
    svg += f'<rect x="40" y="{y-28}" width="1200" height="60" rx="10" fill="{PANEL}" stroke="#223049"/>'
    svg += f'<circle cx="64" cy="{y}" r="6" fill="{GREEN}"/>'
    svg += f'<text x="84" y="{y+5}" fill="{INK}" font-size="15" font-weight="700">{art}</text>'
    svg += f'<text x="330" y="{y+5}" fill="{SUB}" font-size="13.5">{req}</text>'
    svg += f'<text x="800" y="{y+5}" fill="{CYAN}" font-size="13">{proof}</text>'
    y += 72

svg += f'''
<rect x="40" y="636" width="1200" height="40" rx="8" fill="{PANEL}" stroke="{VIOLET}"/>
<text x="60" y="661" fill="{INK}" font-size="13">Matrice de traçabilité technique — ni certification ni avis juridique. Déclenchement selon le profil déclaré du tenant.</text>
<text x="40" y="620" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · vigie/docs/COMPLIANCE-MATRIX.md</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "compliance.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
