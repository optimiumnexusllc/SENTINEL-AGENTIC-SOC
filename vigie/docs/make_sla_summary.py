#!/usr/bin/env python3
"""docs/screenshots/sla-summary.png : gouvernance des SLA de remediation —
resume par bande, dépassements mis en avant. GET /vulnerabilities/sla (RLS)."""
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


# (bande, ouvertes, dépassements, couleur bande)
bands = [
    ("P1", 4, 2, RED),
    ("P2", 7, 1, AMBER),
    ("P3", 12, 0, CYAN),
    ("P4", 9, 0, SUB),
]

rows_svg = ""
for i, (b, op, od, col) in enumerate(bands):
    y = 180 + i * 46
    odcol = RED if od > 0 else GREEN
    rows_svg += t(72, y, col, b, 14, True, "700")
    rows_svg += t(150, y, INK, f"{op} ouvertes", 13)
    rows_svg += t(330, y, odcol, f"{od} en dépassement", 13, False, "700" if od else "400")
    # barre
    rows_svg += f'<rect x="150" y="{y + 10}" width="360" height="6" rx="3" fill="#1b2b47"/>'
    if op:
        w_over = int(360 * od / op)
        rows_svg += f'<rect x="150" y="{y + 10}" width="{w_over}" height="6" rx="3" fill="{RED}"/>'

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Gouvernance des SLA de remédiation — tenir la promesse SOC-as-a-Service", 20, False, "700")}
{t(40, 72, CYAN, "GET /vulnerabilities/sla (RLS, tenant-scopé) — ouvertes, dépassements, échéances proches, par bande", 13)}

{panel(40, 96, 560, 360, "#24324d")}
{t(72, 128, INK, "Par bande", 14, False, "700")}
{rows_svg}
{t(72, 400, SUB, "Seuls les états ouverts (open, in_progress) comptent.", 11)}
{t(72, 420, SUB, "Une échéance absente vaut on_track (pas de dépassement).", 11)}
{t(72, 440, SUB, "Classification pure et déterministe (sla.ts), horodatage figé.", 11)}

{panel(620, 96, 520, 170, RED)}
{t(644, 128, INK, "Totaux", 14, False, "700")}
{t(644, 164, RED, "3", 30, True, "700")}{t(690, 164, SUB, "en dépassement de SLA", 13)}
{t(644, 210, AMBER, "5", 24, True, "700")}{t(680, 210, SUB, "échéance &lt; 72 h (due_soon)", 12)}
{t(644, 244, GREEN, "32", 18, True, "700")}{t(690, 244, SUB, "ouvertes au total", 12)}

{panel(620, 282, 520, 174, CYAN)}
{t(644, 314, INK, "Au portail", 14, False, "700")}
{t(644, 346, SUB, "Bandeau sur la page Vulnérabilités :", 12)}
<rect x="644" y="362" width="470" height="34" rx="8" fill="#2a1414" stroke="{RED}"/>
{t(660, 384, INK, "SLA : 32 ouverte(s) · 3 en dépassement (dont 2 en P1)", 12)}
{t(644, 430, SUB, "Résumé indicatif : s'il échoue, la page reste utilisable", 11)}
{t(644, 448, SUB, "(dégradation honnête, jamais d'erreur bloquante).", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "sla-summary.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
