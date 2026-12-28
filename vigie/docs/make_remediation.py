#!/usr/bin/env python3
"""docs/screenshots/remediation.png : cycle de remédiation des vulnérabilités —
assignation, correction, MTTR, dérivé de GET /vulnerabilities/remediation-metrics."""
import os
import cairosvg

W, H = 1180, 540
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


def arrow(x1, y1, x2, y2, col=CYAN):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="2" marker-end="url(#a)"/>'


steps = [
    ("created_at", "Détection", CYAN, "ingestion + scoring"),
    ("assign", "Assignation", VIOLET, "POST /assign · responsable"),
    ("remediate", "Correction", GREEN, "POST /remediate · fixed_at"),
]
sx, sw, sgap = 40, 340, 30
flow = ""
for i, (jal, label, col, detail) in enumerate(steps):
    x = sx + i * (sw + sgap)
    flow += box(x, 108, sw, 78, col)
    flow += t(x + 18, 136, INK, label, 15, False, "700")
    flow += t(x + 18, 158, SUB, jal, 11, True)
    flow += t(x + 18, 176, SUB, detail, 10)
    if i < len(steps) - 1:
        flow += arrow(x + sw, 147, x + sw + sgap, 147)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Cycle de remédiation des vulnérabilités — MTTR", 22, False, "700")}
{t(40, 74, SUB, "Symétrique du cycle de vie des incidents. Le SLA mesure le respect des échéances ; la remédiation mesure la RÉALISATION : qui corrige, quand, en combien de temps.", 12)}

{flow}

{box(40, 212, 540, 150, GREEN)}
{t(64, 240, INK, "GET /v1/vulnerabilities/remediation-metrics (RLS)", 13, False, "700")}
{t(64, 268, SUB, "mttr_minutes   = moyenne created_at -> fixed_at", 12, True)}
{t(64, 290, SUB, "remediated · open · unassigned_open", 12, True)}
{t(64, 312, SUB, "assigned_open", 12, True)}
{t(64, 342, SUB, "null (pas 0) si aucune correction : pas de MTTR trompeur.", 10)}

{box(600, 212, 540, 150, VIOLET)}
{t(624, 240, INK, "/metrics (Prometheus, agrégé inter-tenant)", 13, False, "700")}
{t(624, 268, SUB, "vigie_vuln_mttr_minutes", 11, True)}
{t(624, 290, SUB, "vigie_vuln_unassigned_open  -> alerte", 11, True)}
{t(624, 312, SUB, "vigie_vuln_remediated_total · vigie_vuln_open", 11, True)}
{t(624, 342, SUB, "SECURITY DEFINER : moyennes + comptes, jamais de ligne tenant.", 10)}

{box(40, 384, 1100, 72, CYAN)}
{t(64, 410, INK, "« Mean time to remediate » — la métrique clé de la gestion des vulnérabilités", 13, False, "700")}
{t(64, 432, SUB, "• Avec le MTTR des incidents, Vigie répond par des chiffres mesurés aux deux KPI d'un SOC managé : temps de réponse ET de remédiation.", 11)}
{t(64, 450, SUB, "• Assignation + correction auditées (vuln_assign / vuln_remediate). Idempotentes. Isolation tenant prouvée (contrôle RLS 14).", 11)}

{box(40, 478, 1100, 46, AMBER)}
{t(64, 505, SUB, "Réutilise les colonnes existantes : created_at (première détection) et state ; ajoute assigned_to / fixed_at / fixed_by. API 314 · RLS 14/14.", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "remediation.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
