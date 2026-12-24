#!/usr/bin/env python3
"""docs/screenshots/cti-posture.png : posture de fraîcheur CTI du parc —
gauges Prometheus + alerte si des signaux se périment silencieusement."""
import os
import cairosvg

W, H = 1180, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER = "#22D3EE", "#22C55E", "#F59E0B"
MONO = "DejaVu Sans Mono,monospace"


def panel(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Posture de fraîcheur CTI du parc — métrique + alerte", 20, False, "700")}
{t(40, 72, CYAN, "GET /metrics expose des compteurs AGRÉGÉS (aucune CVE, aucune donnée tenant) — scrutés par Prometheus", 13)}

{panel(40, 96, 560, 180, "#24324d")}
{t(64, 124, INK, "/metrics (extrait)", 13, True, "700")}
{t(64, 156, SUB, "# TYPE vigie_cti_signals_total gauge", 12, True)}
{t(64, 180, GREEN, "vigie_cti_signals_total 128", 13, True, "700")}
{t(64, 212, SUB, "# TYPE vigie_cti_signals_stale gauge", 12, True)}
{t(64, 236, AMBER, "vigie_cti_signals_stale 7", 13, True, "700")}
{t(64, 262, SUB, "7 signaux non rafraîchis depuis > 7 j", 11)}

{panel(620, 96, 520, 180, AMBER)}
{t(644, 124, INK, "PrometheusRule : groupe vigie-cti", 13, False, "700")}
{t(644, 156, SUB, "alert:", 12, True)}{t(710, 156, AMBER, "VigieRenseignementPerime", 12, True, "700")}
{t(644, 180, SUB, "expr:", 12, True)}{t(710, 180, INK, "vigie_cti_signals_stale > 0", 12, True)}
{t(644, 204, SUB, "for:", 12, True)}{t(710, 204, INK, "6h", 12, True)}
{t(644, 228, SUB, "severity:", 12, True)}{t(760, 228, AMBER, "warning", 12, True)}
{t(644, 256, SUB, "-> rafraîchir le flux, puis recompute", 11)}

{panel(40, 296, 1100, 90, CYAN)}
{t(64, 324, INK, "Le même patron que la fraîcheur d'ancrage", 13, False, "700")}
{t(64, 352, SUB, "vigie_anchor_last_success → VigieAncrageObsolete  ·  vigie_cti_signals_stale → VigieRenseignementPerime.", 12)}
{t(64, 374, SUB, "Une garantie qui se périme en silence devient un signal supervisé — jamais une dégradation invisible.", 12)}

{panel(40, 406, 1100, 86, GREEN)}
{t(64, 436, INK, "Agrégé et sûr", 13, False, "700")}
{t(64, 464, SUB, "Comptes globaux (count + count FILTER) — aucune CVE, aucun tenant exposé. Seuil unique partagé", 12)}
{t(64, 484, SUB, "avec l'API (CTI_STALE_THRESHOLD_SECONDS). Endpoint /metrics public, restreint par NetworkPolicy.", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "cti-posture.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
