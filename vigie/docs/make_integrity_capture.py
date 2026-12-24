#!/usr/bin/env python3
"""Génère docs/screenshots/integrity.png : panneau portail de supervision de
l'intégrité de la piste d'audit — état de la chaîne (recalculé serveur), tête
scellée + horodatée, et bouton de téléchargement de head.json à ancrer. SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER = "#22D3EE", "#22C55E", "#F59E0B"


def kv(x, y, k, v, vcolor=INK):
    return (f'<text x="{x}" y="{y}" fill="{SUB}" font-size="12">{k}</text>'
            f'<text x="{x+210}" y="{y}" fill="{vcolor}" font-size="12.5" font-family="monospace">{v}</text>')


rows = [
    ("Tête de chaîne", "0123456789abcdef…", INK),
    ("Entrées", "128", INK),
    ("Algorithme", "sha256 + hmac-sha256", INK),
    ("Sceau HMAC", "présent", GREEN),
    ("Horodatage RFC 3161", "obtenu", GREEN),
    ("Instant", "2026-12-24T07:00:00Z", SUB),
]
kv_svg = ""
yy = 300
for k, v, c in rows:
    kv_svg += kv(470, yy, k, v, c)
    yy += 30

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="22" font-weight="700">Intégrité de la piste d'audit — portail plateforme</text>
<text x="40" y="72" fill="{CYAN}" font-size="13">Registre append-only chaîné des exports · état recalculé côté serveur à la demande (verify + head)</text>

<rect x="40" y="100" width="1140" height="60" rx="10" fill="#0e2a1a" stroke="{GREEN}"/>
<text x="60" y="137" fill="{GREEN}" font-size="15" font-weight="700">✓ Chaîne intègre : 128/128 maillon(s) vérifié(s).</text>

<rect x="40" y="188" width="390" height="300" rx="12" fill="{PANEL}" stroke="{AMBER}"/>
<text x="60" y="218" fill="{INK}" font-size="14" font-weight="700">Si une entrée est altérée</text>
<text x="60" y="250" fill="{SUB}" font-size="12">role=alert, jamais masqué :</text>
<rect x="60" y="266" width="350" height="54" rx="8" fill="#2a160e" stroke="{AMBER}"/>
<text x="74" y="290" fill="{AMBER}" font-size="12.5">Chaîne ROMPUE à l'entrée 37</text>
<text x="74" y="308" fill="{AMBER}" font-size="11.5" font-family="monospace">(vérifiés 36/128) — entry_hash mismatch</text>
<text x="60" y="352" fill="{SUB}" font-size="12">Dégradation honnête : un appel</text>
<text x="60" y="372" fill="{SUB}" font-size="12">verify en échec affiche</text>
<text x="60" y="392" fill="{SUB}" font-size="12">« indisponible », jamais un faux</text>
<text x="60" y="412" fill="{SUB}" font-size="12">« intègre » (4 tests de rendu).</text>

<rect x="450" y="188" width="730" height="300" rx="12" fill="{PANEL}" stroke="{CYAN}"/>
<text x="470" y="218" fill="{INK}" font-size="14" font-weight="700">Tête scellée + horodatée</text>
<line x1="470" y1="232" x2="1160" y2="232" stroke="#223049"/>
{kv_svg}
<rect x="470" y="438" width="420" height="34" rx="8" fill="#0e2230" stroke="{CYAN}"/>
<text x="486" y="460" fill="{CYAN}" font-size="12.5">⭳ Télécharger head.json à ancrer</text>
<text x="906" y="460" fill="{SUB}" font-size="11">→ verify-anchor.sh (openssl seul)</text>

<text x="40" y="528" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · /platform · BFF export-log-verify + export-log-head · 109 tests portail</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "integrity.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
