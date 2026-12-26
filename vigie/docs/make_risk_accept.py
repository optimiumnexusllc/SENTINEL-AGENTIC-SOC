#!/usr/bin/env python3
"""docs/screenshots/risk-accept.png : acceptation de risque outillee — bornee dans
le temps, ré-entrée au SLA a l'expiration. POST /vulnerabilities/{id}/accept."""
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
{t(40, 46, INK, "Acceptation de risque outillée — bornée, et jamais une exemption éternelle", 20, False, "700")}
{t(40, 72, CYAN, "POST /vulnerabilities/{id}/accept (rôle responder) — justification + échéance obligatoires", 13)}

{panel(40, 96, 545, 200, "#24324d")}
{t(64, 124, INK, "Requête", 13, False, "700")}
{t(64, 152, SUB, "{", 12, True)}
{t(84, 174, INK, "\"reason\": \"correctif planifié au", 11, True)}
{t(84, 192, INK, "            prochain cycle de maint.\",", 11, True)}
{t(84, 214, INK, "\"until\": \"2027-03-26T00:00:00Z\"", 11, True)}
{t(64, 236, SUB, "}", 12, True)}
{t(64, 270, GREEN, "200  state=accepted, accepted_until=…", 12, True, "700")}

{panel(605, 96, 535, 200, AMBER)}
{t(629, 124, INK, "Garde-fous déterministes", 13, False, "700")}
{t(629, 156, AMBER, "✓", 12, False, "700")}{t(655, 156, SUB, "justification ≥ 8 caractères", 12)}
{t(629, 182, AMBER, "✓", 12, False, "700")}{t(655, 182, SUB, "échéance dans le futur", 12)}
{t(629, 208, AMBER, "✓", 12, False, "700")}{t(655, 208, SUB, "horizon maximal 365 jours", 12)}
{t(629, 234, AMBER, "✓", 12, False, "700")}{t(655, 234, SUB, "approbateur (sub) + horodatage tracés", 12)}
{t(629, 262, RED, "✗", 12, False, "700")}{t(655, 262, SUB, "hors tenant -> 404 (pas de fuite)", 12)}

{panel(40, 312, 1100, 92, RED)}
{t(64, 342, INK, "La clé : ré-entrée automatique au SLA", 14, False, "700")}
{t(64, 372, SUB, "accepted → hors SLA TANT QUE accepted_until est dans le futur.  Dès que l'échéance passe, la vulnérabilité", 12)}
{t(64, 392, SUB, "RÉ-ENTRE dans le SLA (comptée open/overdue) — l'acceptation n'exempte jamais indéfiniment (CLAUDE.md §5).", 12)}

{panel(40, 420, 1100, 92, GREEN)}
{t(64, 450, INK, "Cohérent de bout en bout", 13, False, "700")}
{t(64, 478, SUB, "Le résumé /vulnerabilities/sla ET la métrique parc (parc_sla_metrics) appliquent la même règle de ré-entrée :", 12)}
{t(64, 498, SUB, "une acceptation expirée réapparaît partout — endpoint tenant, métrique Prometheus, alerte VigieSlaEnDepassement.", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "risk-accept.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
