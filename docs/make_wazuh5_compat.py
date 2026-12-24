#!/usr/bin/env python3
"""Génère docs/screenshots/wazuh5-compat.png : garde-fou de série Wazuh — pourquoi
SENTINEL 4.38.x reste sur Wazuh 4.14.x et refuse un socle 5.0 cassant. SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 600
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"
MONO = "DejaVu Sans Mono,monospace"

rows = [
    ("Filebeat", "présent (manager→indexeur)", "SUPPRIMÉ (lien direct)"),
    ("Normalisation", "analysisd + règles 100900-5", "nouveau moteur (YAML WCS)"),
    ("Détection", "règles locales / rule-sync", "indexeur (Security Analytics)"),
    ("Schéma", "wazuh-alerts-4.x", "WCS imposé"),
    ("OpenSearch", "2.x", "3.x"),
    ("CTI / contenu", "détecteur local + sources", "distribution cloud"),
]
tr = ""
yy = 196
for name, a, b in rows:
    tr += f'<text x="70" y="{yy}" fill="{INK}" font-size="12" font-weight="600">{name}</text>'
    tr += f'<text x="250" y="{yy}" fill="{GREEN}" font-size="11.5" font-family="{MONO}">{a}</text>'
    tr += f'<text x="640" y="{yy}" fill="{AMBER}" font-size="11.5" font-family="{MONO}">{b}</text>'
    yy += 30

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">Garde-fou de série Wazuh — SENTINEL reste sur 4.14.x, refuse un socle 5.0</text>
<text x="40" y="70" fill="{CYAN}" font-size="13">La console propose Wazuh 5.0 (changement d'architecture cassant). Le preflight échoue vite plutôt que casser l'intégration.</text>

<rect x="40" y="96" width="1140" height="300" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="250" y="150" fill="{GREEN}" font-size="13" font-weight="700">SENTINEL 4.38.x (Wazuh 4.14.x)</text>
<text x="640" y="150" fill="{AMBER}" font-size="13" font-weight="700">Wazuh 5.0 (non pris en charge)</text>
<line x1="60" y1="166" x2="1160" y2="166" stroke="#223049"/>
{tr}

<rect x="40" y="420" width="560" height="150" rx="12" fill="#06101d" stroke="{RED}"/>
<text x="60" y="446" fill="{INK}" font-size="13" font-weight="700">Preflight — garde des 3 paquets cœur</text>
<text x="60" y="470" fill="{RED}" font-size="11" font-family="{MONO}">FATAL Wazuh serie 5.x detectee -> cible 4.x</text>
<text x="60" y="488" fill="{AMBER}" font-size="11" font-family="{MONO}">FATAL etat MIXTE (montee partielle : idx 5, mgr 4)</text>
<text x="60" y="508" fill="{SUB}" font-size="11" font-family="{MONO}">-> upgrade-notes · docs/WAZUH-5-COMPAT.md</text>
<text x="60" y="534" fill="{GREEN}" font-size="11" font-family="{MONO}">manager+indexer+dashboard verifies (fonction pure)</text>
<text x="60" y="552" fill="{GREEN}" font-size="11" font-family="{MONO}">4.14 OK · 5.0 REFUS · MIXTE REFUS (testé 16/16)</text>

<rect x="620" y="420" width="560" height="150" rx="12" fill="#06101d" stroke="{GREEN}"/>
<text x="640" y="450" fill="{INK}" font-size="13" font-weight="700">Recommandation</text>
<text x="640" y="478" fill="{SUB}" font-size="11.5">Rester sur 4.14.x (paquets gelés apt-mark hold).</text>
<text x="640" y="498" fill="{SUB}" font-size="11.5">Ne pas cliquer « upgrade » 5.0 dans la console.</text>
<text x="640" y="518" fill="{SUB}" font-size="11.5">Les agents 4.14.x restent compatibles d'un</text>
<text x="640" y="536" fill="{SUB}" font-size="11.5">manager 5.x (mode réduit) → migration sans</text>
<text x="640" y="554" fill="{SUB}" font-size="11.5">casser les points de collecte.</text>

<text x="40" y="590" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — SENTINEL-AGENTIC-SOC v4.38.5 · garde 3 paquets (manager+indexeur+dashboard) + etat mixte</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "wazuh5-compat.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
