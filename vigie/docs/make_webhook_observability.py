#!/usr/bin/env python3
"""docs/screenshots/webhook_observability.png : supervision opérateur de la
livraison webhook (métriques Prometheus parc + alerte), sans franchir la RLS."""
import os
import cairosvg

W, H = 1180, 540
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


gauges = [
    ("vigie_webhook_deliveries_total", "tentatives (parc)", "42", GREEN),
    ("vigie_webhook_delivery_failures_total", "échecs (non 2xx / réseau)", "3", RED),
    ("vigie_webhook_pending_backoff", "en attente de ré-essai", "1", AMBER),
    ("vigie_webhook_configured_tenants", "webhooks configurés", "5", CYAN),
]
gy = 150
rows = ""
for i, (name, desc, val, col) in enumerate(gauges):
    y = gy + i * 56
    rows += box(64, y, 700, 46, col)
    rows += t(80, y + 20, INK, name, 12, True, "700")
    rows += t(80, y + 38, SUB, desc, 10)
    rows += t(748, y + 30, col, val, 18, True, "700", "end")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Supervision de la livraison webhook (Prometheus)", 22, False, "700")}
{t(40, 74, SUB, "L'opérateur suit la distribution sur tout le parc — comptes agrégés uniquement, jamais de donnée tenant, sans franchir la RLS.", 12)}

{t(64, 128, VIOLET, "GET /metrics  —  parc_webhook_delivery_metrics() (SECURITY DEFINER, GRANT vigie_app)", 12, True, "700")}
{rows}

{box(800, 150, 336, 214, RED)}
{t(820, 178, INK, "Alerte Prometheus", 13, False, "700")}
{t(820, 202, RED, "VigieWebhookLivraisonEnBackoff", 11, True, "700")}
{t(820, 226, SUB, "expr: vigie_webhook_pending_backoff > 0", 10, True)}
{t(820, 244, SUB, "for: 30m  ·  severity: warning", 10, True)}
{t(820, 272, SUB, "Un webhook tenant échoue durablement", 11)}
{t(820, 290, SUB, "(endpoint en panne ou mal configuré).", 11)}
{t(820, 316, SUB, "Détail par tenant via", 11)}
{t(820, 334, SUB, "/v1/notifications/deliveries", 10, True)}
{t(820, 352, SUB, "(authentifié par tenant, RLS).", 11)}

{box(64, 390, 1072, 54, CYAN)}
{t(88, 416, INK, "Même motif éprouvé que les autres agrégats parc", 13, False, "700")}
{t(88, 438, SUB, "SECURITY DEFINER (comptes seulement) -> renderParcMetrics -> /metrics public (NetworkPolicy supervision). mesurer → … → distribuer → OBSERVER. API 347 · RLS 16/16.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "webhook_observability.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
