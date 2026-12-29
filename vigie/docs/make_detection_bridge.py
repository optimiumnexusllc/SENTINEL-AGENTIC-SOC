#!/usr/bin/env python3
"""docs/screenshots/detection_bridge.png : pont SENTINEL -> Vigie. Les detections
correlees du bus remontent en incidents dans le portail managé, cloisonnees."""
import os
import cairosvg

W, H = 1180, 460
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


def arrow(x1, y1, x2, y2, col=CYAN):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="2.4" marker-end="url(#a)"/>'


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Pont SENTINEL -> Vigie : la detection devient un incident", 22, False, "700")}
{t(40, 74, SUB, "Les deux produits s'unissent : une detection correlee du bus remonte dans le portail managé, cloisonnee et idempotente.", 12)}

<!-- SENTINEL -->
{box(40, 120, 300, 170, VIOLET)}
{t(60, 148, VIOLET, "SENTINEL (bus)", 13, False, "700")}
{box(60, 162, 260, 44, CYAN)}
{t(74, 182, INK, "detections.&lt;tenant&gt;", 11, True, "700")}
{t(74, 198, SUB, "T1110.003 pulverisation", 9.5, True)}
{t(60, 232, SUB, "enveloppe OCSF-lite", 10)}
{t(60, 250, SUB, "tenant = slug (ex. corp)", 10, True)}
{t(60, 272, SUB, "severity_id, finding.mitre, ip", 9.5, True)}

{arrow(340, 205, 430, 205)}
{t(385, 192, SUB, "pont", 10, False, "700", "middle")}
{t(385, 230, SUB, "role ingest", 9, True, "400", "middle")}

<!-- Vigie ingest -->
{box(430, 120, 320, 170, GREEN)}
{t(450, 148, GREEN, "POST /v1/ingest/detection", 12, True, "700")}
{t(450, 176, SUB, "• slug -> UUID (registre tenants,", 10)}
{t(462, 192, SUB, "valide ; jamais depuis le jeton)", 10)}
{t(450, 214, SUB, "• idempotent (ingest_receipt) :", 10)}
{t(462, 230, SUB, "rejeu -> meme incident", 10)}
{t(450, 252, SUB, "• severity_id OCSF -> S1..S4", 10)}
{t(450, 274, SUB, "• ecritures via withTenant -> RLS", 10)}

{arrow(750, 205, 840, 205)}

<!-- Portail -->
{box(840, 120, 300, 170, AMBER)}
{t(860, 148, AMBER, "Portail managé", 13, False, "700")}
{box(860, 162, 260, 48, RED)}
{t(874, 182, INK, "Incident S2", 11, False, "700")}
{t(874, 199, SUB, "SENTINEL-T1110.003-203.0.113.5", 8.5, True)}
{t(860, 236, SUB, "+ plan SOAR enrole :", 10)}
{t(860, 256, SUB, "motif ATT&amp;CK -> pb-brute-force", 9.5, True)}
{t(860, 278, SUB, "SLA ack/resolution poses", 10)}

{box(40, 322, 1100, 108, CYAN)}
{t(64, 350, INK, "Boucle complete, bout en bout", 14, False, "700")}
{t(64, 376, SUB, "10 connecteurs -> normaliser -> events.&lt;tenant&gt; -> correler -> detections.&lt;tenant&gt; -> PONT -> incident + SOAR dans le portail.", 11)}
{t(64, 396, SUB, "Meme modele de confiance que l'ingestion Wazuh (tenant resolu, jamais du jeton). Cloisonnement tenant verifie par test (A ne voit pas B).", 11)}
{t(64, 416, SUB, "API 356 tests (dont +9 : adaptateur + e2e creation/idempotence/isolation/403/404). Contrat OpenAPI + smoke CI.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "detection_bridge.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
