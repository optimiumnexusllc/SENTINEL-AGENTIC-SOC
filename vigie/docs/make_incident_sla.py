#!/usr/bin/env python3
"""docs/screenshots/incident-sla.png : SLA de prise en charge des incidents —
delai par gravite, acquittement audite, dépassements mesures."""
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


# (gravite, delai, ouverts, depassements, couleur)
rows = [
    ("S1", "15 min", 2, 1, RED),
    ("S2", "1 h", 3, 0, AMBER),
    ("S3", "4 h", 5, 0, CYAN),
    ("S4", "24 h", 4, 0, SUB),
]
rows_svg = ""
for i, (sev, dl, op, od, col) in enumerate(rows):
    y = 182 + i * 44
    rows_svg += f'<rect x="64" y="{y - 16}" width="30" height="22" rx="5" fill="{col}"/>'
    rows_svg += t(71, y, "#06101d", sev, 12, False, "700")
    rows_svg += t(120, y, SUB, f"délai {dl}", 12)
    rows_svg += t(280, y, INK, f"{op} en attente", 13)
    odcol = RED if od else GREEN
    rows_svg += t(440, y, odcol, f"{od} dépassement" + ("s" if od != 1 else ""), 13, False, "700" if od else "400")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "SLA de prise en charge des incidents — le cœur de la promesse SOC managé", 20, False, "700")}
{t(40, 72, CYAN, "GET /incidents/sla — délai d'acquittement par gravité ; dépassements mesurés et ventilés", 13)}

{panel(40, 100, 620, 300, "#24324d")}
{t(64, 132, INK, "Par gravité", 14, False, "700")}
{rows_svg}
{t(64, 372, SUB, "ack_due = aware_at + délai/gravité, posé dès la création de l'incident.", 11)}
{t(64, 390, SUB, "open = en attente de prise en charge (ni acquitté, ni contenu/clos).", 11)}

{panel(680, 100, 460, 300, GREEN)}
{t(704, 132, INK, "Acquittement", 14, False, "700")}
{t(704, 162, SUB, "POST /incidents/ID/ack (responder)", 12, True)}
{t(704, 190, GREEN, "✔", 12, False, "700")}{t(726, 190, SUB, "idempotent : le 1er acquittement fait foi", 11)}
{t(704, 214, GREEN, "✔", 12, False, "700")}{t(726, 214, SUB, "approbateur (sub) + horodatage tracés", 11)}
{t(704, 238, GREEN, "✔", 12, False, "700")}{t(726, 238, SUB, "audité (incident_ack) dans la même transaction", 11)}
{t(704, 262, GREEN, "✔", 12, False, "700")}{t(726, 262, SUB, "hors tenant -> 404 (RLS)", 11)}
{t(704, 300, INK, "Verdict possible", 13, False, "700")}
{t(704, 326, SUB, "acknowledged · overdue · due_soon · on_track · closed", 11, True)}
{t(704, 352, SUB, "Un incident acquitté sort de l'attente ;", 11)}
{t(704, 370, SUB, "un incident clos n'attend plus de prise en charge.", 11)}

{panel(40, 416, 1100, 72, CYAN)}
{t(64, 446, INK, "Même patron que les SLA de remédiation", 13, False, "700")}
{t(64, 470, SUB, "La colonne ack_due existait (§10) mais n'était ni posée ni mesurée : désormais câblée de bout en bout —", 12)}
{t(64, 488, SUB, "délai par gravité à la création, acquittement audité, résumé des dépassements par gravité. Pur et testé.", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "incident-sla.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
