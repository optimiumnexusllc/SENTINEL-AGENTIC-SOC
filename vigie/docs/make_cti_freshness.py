#!/usr/bin/env python3
"""Génère docs/screenshots/cti-freshness.png : gouvernance de fraîcheur du
renseignement (CTI). Le signal périmé est signalé, jamais appliqué en silence."""
import os
import cairosvg

W, H = 1180, 540
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"
MONO = "DejaVu Sans Mono,monospace"


def panel(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Fraîcheur du renseignement (CTI) — un signal périmé est signalé, pas appliqué en silence", 20, False, "700")}
{t(40, 72, CYAN, "GET /cti/{{cve}} expose as_of / age_seconds / stale — seuil 7 j (EPSS quotidien, KEV fréquent)", 13)}

{panel(40, 96, 545, 180, GREEN)}
{t(64, 126, INK, "CVE-2026-1337 — signal frais", 14, False, "700")}
{t(64, 160, SUB, "kev", 12, True)}{t(260, 160, GREEN, "true", 12, True)}
{t(64, 184, SUB, "epss", 12, True)}{t(260, 184, INK, "0.942", 12, True)}
{t(64, 208, SUB, "as_of", 12, True)}{t(260, 208, INK, "2026-12-24T06:00Z", 12, True)}
{t(64, 232, SUB, "age_seconds", 12, True)}{t(260, 232, INK, "57 600  (16 h)", 12, True)}
{t(64, 256, SUB, "stale", 12, True)}{t(260, 256, GREEN, "false  ✔ fiable", 12, True, "700")}

{panel(605, 96, 535, 180, AMBER)}
{t(629, 126, INK, "CVE-2025-0001 — signal périmé", 14, False, "700")}
{t(629, 160, SUB, "kev", 12, True)}{t(825, 160, INK, "true", 12, True)}
{t(629, 184, SUB, "epss", 12, True)}{t(825, 184, INK, "0.610", 12, True)}
{t(629, 208, SUB, "as_of", 12, True)}{t(825, 208, INK, "2025-11-20T09:00Z", 12, True)}
{t(629, 232, SUB, "age_seconds", 12, True)}{t(825, 232, INK, "3 110 400  (36 j)", 12, True)}
{t(629, 256, SUB, "stale", 12, True)}{t(825, 256, AMBER, "true  ! à rafraîchir", 12, True, "700")}

{panel(40, 296, 1100, 100, "#24324d")}
{t(64, 324, INK, "POST /vulnerabilities/recompute", 14, True, "700")}
{t(64, 356, SUB, "{{ \"recomputed\": 128, \"changed\": 12, ", 13, True)}{t(515, 356, AMBER, "\"stale_cti\": 7", 13, True, "700")}{t(650, 356, SUB, " }}", 13, True)}
{t(64, 380, SUB, "7 priorités reposent sur un renseignement périmé — remontées à l'opérateur et auditées (score inchangé).", 12)}

{panel(40, 416, 1100, 92, CYAN)}
{t(64, 446, INK, "Principe (CLAUDE.md §4/§5)", 13, False, "700")}
{t(64, 474, SUB, "Un KEV vrai le reste probablement : le score garde le signal. La péremption est une baisse de", 12)}
{t(64, 494, SUB, "confiance — rendue VISIBLE (as_of, stale, compteur, audit), jamais une dégradation silencieuse.", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "cti-freshness.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
