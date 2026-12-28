#!/usr/bin/env python3
"""docs/screenshots/incident-lifecycle.png : cycle de vie de l'incident —
assignation, résolution, MTTA/MTTR, dérivé de GET /incidents/metrics."""
import os
import cairosvg

W, H = 1180, 560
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


# Étapes du cycle de vie (jalon, libellé, couleur)
steps = [
    ("aware_at", "Détection", CYAN, "ingestion Wazuh"),
    ("ack", "Acquittement", GREEN, "POST /ack · MTTA"),
    ("assign", "Assignation", VIOLET, "POST /assign · analyste"),
    ("resolve", "Résolution", AMBER, "POST /resolve · MTTR"),
]
sx, sw, sgap = 40, 250, 24
flow = ""
for i, (jal, label, col, detail) in enumerate(steps):
    x = sx + i * (sw + sgap)
    flow += box(x, 110, sw, 78, col)
    flow += t(x + 18, 138, INK, label, 15, False, "700")
    flow += t(x + 18, 160, SUB, jal, 11, True)
    flow += t(x + 18, 178, SUB, detail, 10)
    if i < len(steps) - 1:
        flow += arrow(x + sw, 149, x + sw + sgap, 149)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Cycle de vie de l'incident — case management + MTTA/MTTR", 22, False, "700")}
{t(40, 74, SUB, "Là où l'acquittement mesure la prise en charge, le cycle de vie couvre la suite : assignation d'un analyste, résolution, et temps moyens.", 12)}

{flow}

{box(40, 220, 540, 150, GREEN)}
{t(64, 248, INK, "GET /v1/incidents/metrics (par tenant, RLS)", 13, False, "700")}
{t(64, 276, SUB, "mtta_minutes   = moyenne aware -> acquittement", 12, True)}
{t(64, 298, SUB, "mttr_minutes   = moyenne aware -> resolution", 12, True)}
{t(64, 320, SUB, "resolved · resolution_overdue · unassigned_open", 12, True)}
{t(64, 350, SUB, "null (pas 0) si aucun echantillon : pas de moyenne trompeuse.", 10)}

{box(600, 220, 540, 150, VIOLET)}
{t(624, 248, INK, "/metrics (Prometheus, agrégé inter-tenant)", 13, False, "700")}
{t(624, 276, SUB, "vigie_incidents_mtta_minutes / _mttr_minutes", 11, True)}
{t(624, 298, SUB, "vigie_incidents_resolution_overdue  -> alerte", 11, True)}
{t(624, 320, SUB, "vigie_incidents_unassigned_open", 11, True)}
{t(624, 350, SUB, "SECURITY DEFINER : moyennes + comptes, jamais de ligne tenant.", 10)}

{box(40, 392, 1100, 72, CYAN)}
{t(64, 418, INK, "Pourquoi c'est le cœur du « Service »", 13, False, "700")}
{t(64, 440, SUB, "• Un SOC managé promet des temps de prise en charge ET de résolution. MTTA/MTTR les rendent mesurables et auditables.", 11)}
{t(64, 458, SUB, "• Assignation + résolution audités (incident_assign / incident_resolve). Idempotents. Isolation tenant prouvée (contrôle RLS 13).", 11)}

{box(40, 486, 1100, 52, AMBER)}
{t(64, 512, INK, "Délais de résolution par gravité", 13, False, "700")}
{t(380, 512, SUB, "S1 4 h · S2 8 h · S3 24 h · S4 72 h (resolution_due posé à la création, comme ack_due).", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "incident-lifecycle.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
