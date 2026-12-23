#!/usr/bin/env python3
"""Génère docs/screenshots/metrics.png : observabilité de la chaîne de conformité
— endpoint Prometheus /metrics (posture d'archivage du parc, comptes agrégés via
SECURITY DEFINER) + règles d'alerte. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER, RED = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B", "#EF4444"


def box(x, y, w, h, title, lines, accent, tc=None):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+16}" y="{y+26}" fill="{tc or INK}" font-size="14" font-weight="700">{title}</text>'
    yy = y + 48
    for ln in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{SUB}" font-size="11.5">{ln}</text>'
        yy += 19
    return s


def arrow(x1, y, x2, label, color):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-12}" y2="{y}" stroke="{color}" stroke-width="2"/>'
            f'<path d="M {x2-12} {y-6} L {x2} {y} L {x2-12} {y+6} Z" fill="{color}"/>'
            f'<text x="{(x1+x2)//2}" y="{y-10}" fill="{SUB}" font-size="11" text-anchor="middle">{label}</text>')


METRICS = [
    ("vigie_parc_tenants", "4", SUB),
    ("vigie_parc_reports_issued", "3", SUB),
    ("vigie_parc_reports_archived", "2", GREEN),
    ("vigie_parc_reports_unarchived", "1", RED),
    ("vigie_parc_reports_never_issued", "1", AMBER),
    ("vigie_report_issuance_total", "7", SUB),
    ("vigie_report_issuance_last_timestamp_seconds", "1766…", SUB),
]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="48" fill="{INK}" font-size="23" font-weight="700">Observabilité de la chaîne de conformité — /metrics + alertes</text>
<text x="40" y="74" fill="{CYAN}" font-size="13.5">Endpoint Prometheus · comptes AGRÉGÉS (SECURITY DEFINER, jamais de données tenant) · alerte si des relevés restent non archivés</text>

{box(40, 104, 290, 150, "Source (partagée, fiable)", ["parc_archival_metrics()", "SECURITY DEFINER -> inter-tenant", "ne renvoie que des COMPTES", "même valeur sur toutes les répliques"], VIOLET)}

<rect x="370" y="104" width="470" height="300" rx="12" fill="{PANEL}" stroke="{CYAN}"/>
<text x="388" y="130" fill="{INK}" font-size="14" font-weight="700">GET /metrics  (public, hors /v1, text/plain)</text>
'''

ry = 162
for name, val, color in METRICS:
    svg += f'<text x="388" y="{ry}" fill="{SUB}" font-size="12" font-family="monospace">{name}</text>'
    svg += f'<text x="810" y="{ry}" fill="{color}" font-size="12.5" font-family="monospace" text-anchor="end" font-weight="700">{val}</text>'
    ry += 30

svg += f'''
{box(880, 104, 360, 150, "Règles d'alerte (PrometheusRule)", ["VigieRelevesNonArchives (warning)", "  unarchived > 0 pendant 2 h", "VigieArchivageFige (critical)", "  aucune émission depuis > 24 h"], AMBER, AMBER)}

{arrow(330, 180, 370, "", VIOLET)}
<line x1="840" y1="180" x2="868" y2="180" stroke="{AMBER}" stroke-width="2"/>
<path d="M 856 174 L 868 180 L 856 186 Z" fill="{AMBER}"/>

<rect x="40" y="430" width="1200" height="90" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="456" fill="{INK}" font-size="13.5" font-weight="700">Supervision bouclée</text>
<text x="60" y="482" fill="{RED}" font-size="12.5">unarchived=1 -> alerte : un tenant a un relevé émis mais non mis à l'abri. L'émission groupée planifiée doit le résorber.</text>
<text x="60" y="504" fill="{GREEN}" font-size="12.5">Scrape via annotations prometheus.io sur le Service ; traces + métriques générales par ailleurs en OTLP (otel.ts).</text>

<text x="40" y="548" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · apps/api/src/metrics · packages/db parc_archival_metrics() · deploy/.../prometheus-rules.yaml</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "metrics.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
