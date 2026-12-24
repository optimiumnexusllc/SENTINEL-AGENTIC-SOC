#!/usr/bin/env python3
"""Génère docs/screenshots/compliance-posture.png : posture de conformité agrégée
(verdict unique + constats + export .md) servie par GET /compliance/posture. SVG -> PNG."""
import os
import cairosvg

W, H = 1180, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"
MONO = "DejaVu Sans Mono,monospace"


def panel(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def line(x, y, col, txt, size=12, mono=True, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{txt}</text>'


rows = [
    (GREEN, "Registre chaîné", "intègre — 128/128 maillons vérifiés"),
    (GREEN, "Tête scellée (HMAC)", "oui — key_id 9f3a1c20e7b4d6a8"),
    (GREEN, "Tête horodatée (RFC 3161)", "oui"),
    (AMBER, "Dernier ancrage WORM", "il y a ~61 h (> seuil 48 h)"),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="22" font-weight="700">Posture de conformité — une vue décisionnelle, un verdict</text>
<text x="40" y="72" fill="{CYAN}" font-size="13">GET /platform/compliance/posture — agrège intégrité + scellement/horodatage + fraîcheur d'ancrage (lecture seule)</text>

{panel(40, 96, 1100, 72, AMBER)}
<circle cx="78" cy="132" r="16" fill="{AMBER}"/>
<text x="78" y="137" fill="#06101d" font-size="16" font-weight="700" text-anchor="middle">!</text>
{line(108, 126, INK, "Posture de conformité : DÉGRADÉE", 16, False, "700")}
{line(108, 150, SUB, "registre intègre et attesté, mais une garantie manque — à corriger", 12, False)}

{panel(40, 188, 700, 230, "#24324d")}
<text x="62" y="218" fill="{INK}" font-size="14" font-weight="700">Composantes</text>
{''.join(line(62, 250 + i * 34, col, f"{'✔' if col == GREEN else '!'}  {k}", 12, False, "700") + line(360, 250 + i * 34, SUB, v, 12) for i, (col, k, v) in enumerate(rows))}

{panel(764, 188, 376, 230, "#24324d")}
<text x="786" y="218" fill="{INK}" font-size="14" font-weight="700">Constats</text>
{line(786, 252, AMBER, "• dernier ancrage trop ancien", 12, False)}
{line(786, 274, SUB, "  (> 172800 s)", 11)}
<rect x="786" y="300" width="330" height="40" rx="8" fill="#0e1b33" stroke="{CYAN}"/>
{line(800, 325, CYAN, "⭳ Télécharger le rapport (.md)", 13, False, "700")}
{line(786, 372, SUB, "verdict + constats + état de la", 11, False)}
{line(786, 390, SUB, "chaîne — dossier RSSI / audit", 11, False)}

{panel(40, 438, 1100, 86, "#24324d")}
<text x="62" y="468" fill="{INK}" font-size="13" font-weight="700">Verdict déterministe</text>
{line(62, 496, GREEN, "ok", 12, True, "700")}{line(100, 496, SUB, "intègre + pleinement attesté (ou registre vide)", 12, False)}
{line(360, 496, AMBER, "degraded", 12, True, "700")}{line(470, 496, SUB, "intègre mais garantie manquante", 12, False)}
{line(720, 496, RED, "broken", 12, True, "700")}{line(790, 496, SUB, "chaîne rompue — preuve non opposable", 12, False)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "compliance-posture.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
