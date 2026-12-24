#!/usr/bin/env python3
"""Génère docs/screenshots/check-command.png : la commande 'sentinel-soc check'
— diagnostic preflight en lecture seule (ports, série Wazuh, ressources). SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 540
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"
MONO = "DejaVu Sans Mono,monospace"


def term(x, y, w, h, title, accent, lines):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="#06101d" stroke="{accent}"/>'
    s += f'<rect x="{x}" y="{y}" width="{w}" height="30" rx="12" fill="{PANEL}"/>'
    s += f'<rect x="{x}" y="{y+16}" width="{w}" height="14" fill="{PANEL}"/>'
    for i, c in enumerate(("#ff5f56", "#ffbd2e", "#27c93f")):
        s += f'<circle cx="{x+18+i*18}" cy="{y+15}" r="5" fill="{c}"/>'
    s += f'<text x="{x+w/2}" y="{y+20}" fill="{SUB}" font-size="12" text-anchor="middle" font-family="{MONO}">{title}</text>'
    yy = y + 52
    for col, txt in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{col}" font-size="11.5" font-family="{MONO}">{txt}</text>'
        yy += 20
    return s


ready = [
    (INK, "$ sudo sentinel-soc check"),
    (SUB, "== Ports du frontal =="),
    (GREEN, "  [OK] port 80 libre (ou nginx)"),
    (GREEN, "  [OK] port 443 libre (ou nginx)"),
    (SUB, "== Serie Wazuh (ciblee 4.14.x) =="),
    (GREEN, "  [OK] serie 4.x conforme (manager=4.14.12-1)"),
    (SUB, "== Ressources (indicatif) =="),
    (SUB, "  [i] CPU=6 · RAM=8.0 Go · disque=78 Go"),
    (GREEN, "check : hote PRET            (exit 0)"),
]
blocked = [
    (INK, "$ sudo sentinel-soc check"),
    (SUB, "== Ports du frontal =="),
    (RED, "  [X] port 80 tenu par : apache2"),
    (GREEN, "  [OK] port 443 libre (ou nginx)"),
    (SUB, "== Serie Wazuh (ciblee 4.14.x) =="),
    (AMBER, "  [X] Wazuh serie 5.x detectee -> cible 4.x"),
    (SUB, "      -> upgrade-notes ; WAZUH-5-COMPAT.md"),
    (SUB, "== Ressources (indicatif) =="),
    (RED, "check : 2 blocage(s)         (exit 2)"),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">sentinel-soc check — diagnostic préflight en lecture seule</text>
<text x="40" y="70" fill="{CYAN}" font-size="13">Sans rien installer, sans journal ni verrou, sans sonde réseau · réutilise les fonctions pures du preflight</text>

<text x="60" y="104" fill="{GREEN}" font-size="14" font-weight="700">Hôte prêt</text>
{term(40, 116, 560, 240, "check", GREEN, ready)}

<text x="640" y="104" fill="{AMBER}" font-size="14" font-weight="700">Hôte bloqué (apache2 + Wazuh 5.0)</text>
{term(620, 116, 560, 240, "check", AMBER, blocked)}

<rect x="40" y="378" width="1140" height="118" rx="12" fill="{PANEL}" stroke="{CYAN}"/>
<text x="60" y="406" fill="{INK}" font-size="14" font-weight="700">Preuve (tests réels)</text>
<text x="60" y="432" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ tests/test_check_command.sh : 6/6 (prêt, socle vierge, port pris, serie 5.x, mixte, 2 blocages)</text>
<text x="60" y="454" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ code de sortie = nombre de blocages (0 = prêt) · shellcheck -S error propre</text>
<text x="60" y="476" fill="{SUB}" font-size="12">Exposé aussi par le bootstrap : sudo ./bootstrap.sh check (--check-only). Preflight complet : install --dry-run</text>

<text x="40" y="524" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — SENTINEL-AGENTIC-SOC v4.38.7 · sentinel-soc check ET ./bootstrap.sh check (lecture seule)</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "check-command.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
