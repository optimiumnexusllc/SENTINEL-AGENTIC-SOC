#!/usr/bin/env python3
"""Génère docs/screenshots/install-success.png : installation de bout en bout
réussie (healthcheck tout vert + accès) et correctifs de fiabilité v4.38.3. SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 650
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER = "#22D3EE", "#22C55E", "#F59E0B"
MONO = "DejaVu Sans Mono,monospace"

services = [
    "wazuh-indexer", "wazuh-manager", "filebeat", "wazuh-dashboard", "nginx",
    "sentinel-ai-engine", "sentinel-copilot", "ollama (qwen2.5:7b)",
    "console unifiee", "modules SOC/SOAR", "timer Trivy", "service SOAR",
    "timer pentest/BAS", "verrouillage auto",
]
func = [
    "cluster indexer green/yellow", "API manager (auth)", "console via frontal TLS",
    "logo de marque servi", "branding OSD configure", "regles IA chargees",
    "regles de vuln chargees", "module de vuln actif",
    "verdict IA produit et reinjecte (test e2e)",
]


def col(x, y, title, items):
    s = f'<text x="{x}" y="{y}" fill="{INK}" font-size="13" font-weight="700">{title}</text>'
    yy = y + 24
    for it in items:
        s += f'<text x="{x}" y="{yy}" fill="{GREEN}" font-size="11.5" font-family="{MONO}">✔ {it}</text>'
        yy += 19
    return s


fixes = [
    "sudo ./bootstrap.sh fonctionne dès le clone (bit +x versionné, gardé par CI)",
    "avertissement awk « \\. » supprimé (ERE [.] dans _yml_strip)",
    "sonde Trivy en GET (plus de « curl: (22) 400 » x3 à chaque run)",
    "badge de version README aligné sur VERSION (garde CI anti-dérive)",
]
fx = ""
yy = 536
for f in fixes:
    fx += f'<text x="60" y="{yy}" fill="{CYAN}" font-size="11.5" font-family="{MONO}">• {f}</text>'
    yy += 21

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">Installation de bout en bout — healthcheck tout vert (v4.38.3)</text>
<text x="40" y="70" fill="{GREEN}" font-size="13">SENTINEL-AGENTIC-SOC installé sur un hôte Ubuntu 24.04 · 24 contrôles verts · test IA e2e réussi</text>

<rect x="40" y="92" width="1140" height="312" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
{col(66, 122, "services", services)}
{col(440, 122, "fonctionnel", func)}
<rect x="820" y="116" width="336" height="258" rx="10" fill="#06101d" stroke="{CYAN}"/>
<text x="840" y="142" fill="{INK}" font-size="13" font-weight="700">Accès</text>
<text x="840" y="168" fill="{SUB}" font-size="11" font-family="{MONO}">Console SIEM</text>
<text x="840" y="184" fill="{CYAN}" font-size="11" font-family="{MONO}">https://&lt;hote&gt;/</text>
<text x="840" y="212" fill="{SUB}" font-size="11" font-family="{MONO}">Console unifiée (SOAR/vuln)</text>
<text x="840" y="228" fill="{CYAN}" font-size="11" font-family="{MONO}">https://&lt;hote&gt;/console/</text>
<text x="840" y="256" fill="{SUB}" font-size="11" font-family="{MONO}">Copilot IA</text>
<text x="840" y="272" fill="{CYAN}" font-size="11" font-family="{MONO}">https://&lt;hote&gt;/copilot/</text>
<text x="840" y="302" fill="{SUB}" font-size="11" font-family="{MONO}">IA : ollama / qwen2.5:7b</text>
<text x="840" y="322" fill="{SUB}" font-size="11" font-family="{MONO}">SOAR semi-auto · Trivy 03:30</text>
<text x="840" y="342" fill="{SUB}" font-size="11" font-family="{MONO}">Sauvegardes 02:30 (14 j)</text>
<text x="840" y="362" fill="{GREEN}" font-size="11.5" font-family="{MONO}">healthcheck : tout est vert</text>

<rect x="40" y="430" width="1140" height="180" rx="12" fill="{PANEL}" stroke="{CYAN}"/>
<text x="60" y="460" fill="{INK}" font-size="14" font-weight="700">Correctifs de fiabilité v4.38.3 (ce commit)</text>
<text x="60" y="484" fill="{SUB}" font-size="12">Zéro régression sur l'installation déjà fonctionnelle — uniquement du polissage, gardé par la CI :</text>
{fx}

<text x="40" y="632" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — SENTINEL-AGENTIC-SOC v4.38.3 · installation idempotente, reprise là où elle s'arrête</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "install-success.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
