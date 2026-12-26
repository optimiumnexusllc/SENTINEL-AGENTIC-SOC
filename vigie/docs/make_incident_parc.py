#!/usr/bin/env python3
"""docs/screenshots/incident-parc.png : posture SLA d'acquittement du parc —
metrique Prometheus + alerte, agregee inter-tenant (comptes seuls)."""
import os
import cairosvg

W, H = 1180, 520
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
{t(40, 46, INK, "Posture SLA d'acquittement du parc — métrique + alerte, sans fuite", 20, False, "700")}
{t(40, 72, CYAN, "GET /metrics expose des comptes inter-tenant via parc_incident_sla_metrics() SECURITY DEFINER", 13)}

{panel(40, 96, 560, 190, "#24324d")}
{t(64, 124, INK, "/metrics (extrait)", 13, True, "700")}
{t(64, 152, SUB, "# TYPE vigie_incidents_ack_overdue gauge", 11, True)}
{t(64, 176, GREEN, "vigie_incidents_open 8", 13, True, "700")}
{t(64, 202, RED, "vigie_incidents_ack_overdue 2", 13, True, "700")}
{t(64, 228, AMBER, "vigie_incidents_ack_due_soon 3", 13, True, "700")}
{t(64, 262, SUB, "comptes agrégés sur TOUS les tenants", 11)}

{panel(620, 96, 520, 190, RED)}
{t(644, 124, INK, "PrometheusRule : groupe vigie-incidents", 13, False, "700")}
{t(644, 156, SUB, "alert:", 12, True)}{t(710, 156, RED, "VigieIncidentNonAcquitte", 12, True, "700")}
{t(644, 180, SUB, "expr:", 12, True)}{t(710, 180, INK, "vigie_incidents_ack_overdue > 0", 12, True)}
{t(644, 204, SUB, "for:", 12, True)}{t(710, 204, INK, "10m", 12, True)}
{t(644, 228, SUB, "severity:", 12, True)}{t(760, 228, AMBER, "warning", 12, True)}
{t(644, 262, SUB, "détail par tenant via /v1/incidents/sla", 11)}

{panel(40, 302, 1100, 90, GREEN)}
{t(64, 332, INK, "Isolation préservée malgré l'agrégation", 13, False, "700")}
{t(64, 360, SUB, "La table incident est sous RLS. parc_incident_sla_metrics() (SECURITY DEFINER) ne renvoie QUE des comptes —", 12)}
{t(64, 380, SUB, "vérifié par le contrôle RLS 12 (agrégat inter-tenant vu, lignes jamais). En attente = ouvert ET non acquitté.", 12)}

{panel(40, 408, 1100, 100, CYAN)}
{t(64, 438, INK, "Quatre fronts de supervision, un même patron", 13, False, "700")}
{t(64, 466, SUB, "ancrage · renseignement CTI · SLA remédiation · SLA acquittement incident — chacun mesuré ET alerté.", 12)}
{t(64, 488, SUB, "VigieAncrageObsolete · VigieRenseignementPerime · VigieSlaEnDepassement · VigieIncidentNonAcquitte.", 11, True)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "incident-parc.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
