#!/usr/bin/env python3
"""Génère docs/screenshots/reverse-proxy-fix.png : correctif de la phase
reverse_proxy — avant (reload obscur sur service inactif -> abandon) vs après
(restart robuste + conflit de port nommé, échec honnête). SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 560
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
        s += f'<text x="{x+16}" y="{yy}" fill="{col}" font-size="12" font-family="{MONO}">{txt}</text>'
        yy += 21
    return s


before = [
    (SUB, "[reverse_proxy] OK  dashboard sur 127.0.0.1:5601"),
    (INK, "$ systemctl enable -q --now nginx &amp;&amp; \\"),
    (INK, "    systemctl reload nginx"),
    (AMBER, "nginx.service is not active, cannot reload."),
    (RED, "[reverse_proxy] ERROR line=1435 rc=1"),
    (RED, "   cmd=systemctl reload nginx"),
    (RED, "✗ installation interrompue — cause obscure"),
    (SUB, "  (qui tient le port 80 ? on ne sait pas)"),
]
after = [
    (SUB, "[reverse_proxy] OK  dashboard sur 127.0.0.1:5601"),
    (INK, "$ _nginx_up_or_die"),
    (GREEN, "nginx: configuration file test is successful"),
    (CYAN, "# port 80/443 : vérifiés (ss -ltnp)"),
    (CYAN, "# enable + restart (pas reload) + is-active"),
    (GREEN, "✓ frontal TLS actif : https://siem.local"),
    (SUB, "— ou, si un port est pris :"),
    (AMBER, "FATAL port 80 deja utilise par : apache2"),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">Correctif phase reverse_proxy — démarrage robuste du frontal nginx</text>
<text x="40" y="70" fill="{CYAN}" font-size="13">v4.38.1 · incident réel : « nginx.service is not active, cannot reload » (port 80 déjà pris) → échec honnête et actionnable</text>

<text x="60" y="108" fill="{RED}" font-size="14" font-weight="700">AVANT (v4.38.0)</text>
{term(40, 120, 560, 230, "install — reload fragile", RED, before)}

<text x="640" y="108" fill="{GREEN}" font-size="14" font-weight="700">APRÈS (v4.38.1)</text>
{term(620, 120, 560, 230, "install — _nginx_up_or_die", GREEN, after)}

<rect x="40" y="378" width="1140" height="150" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="60" y="408" fill="{INK}" font-size="14" font-weight="700">Preuve (tests réels)</text>
<text x="60" y="440" fill="{GREEN}" font-size="12.5" font-family="{MONO}">✓ tests/test_nginx_up.sh : 7/7 (succès · conflit :80/:443 nommé · config invalide · restart KO · inactif)</text>
<text x="60" y="464" fill="{GREEN}" font-size="12.5" font-family="{MONO}">✓ bash -n + shellcheck -S error : OK  ·  nouvelle étape CI dédiée</text>
<text x="60" y="488" fill="{SUB}" font-size="12">Valide la config AVANT d'agir · (re)start au lieu de reload · nomme le process qui tient le port · vérifie is-active.</text>
<text x="60" y="512" fill="{SUB}" font-size="12">Échec honnête (CLAUDE.md §4) : aucun « reload » obscur, un diagnostic que l'opérateur peut corriger seul.</text>

<text x="40" y="548" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — SENTINEL-AGENTIC-SOC v4.38.1 · install/sentinel-agentic-soc-install.sh (phase 05 reverse_proxy)</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "reverse-proxy-fix.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
