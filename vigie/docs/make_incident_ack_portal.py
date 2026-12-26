#!/usr/bin/env python3
"""docs/screenshots/incident-ack-portal.png : SLA d'acquittement + bouton
Acquitter dans la page Incidents du portail."""
import os
import cairosvg

W, H = 1180, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def panel(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


rows = [
    ("WZ-1042", "S1", "open", VIOLET, True),
    ("WZ-1039", "S2", "triage", VIOLET, True),
    ("WZ-1021", "S3", "contained", SUB, False),
]
cols = [64, 220, 320, 470, 640]
rows_svg = ""
for i, (ref, sev, st, scol, ack) in enumerate(rows):
    y = 250 + i * 40
    rows_svg += t(cols[0], y, INK, ref, 12, True)
    rows_svg += f'<rect x="{cols[1]}" y="{y - 15}" width="30" height="20" rx="5" fill="{RED if sev == "S1" else (AMBER if sev == "S2" else CYAN)}"/>'
    rows_svg += t(cols[1] + 7, y, "#06101d", sev, 11, False, "700")
    rows_svg += t(cols[2], y, SUB, st, 12, True)
    rows_svg += t(cols[3], y, CYAN, "Dossier réglementaire", 11)
    if ack:
        rows_svg += f'<rect x="{cols[4]}" y="{y - 17}" width="92" height="24" rx="7" fill="{VIOLET}"/>'
        rows_svg += t(cols[4] + 16, y, "#0b1220", "Acquitter", 12, False, "700")
    else:
        rows_svg += t(cols[4] + 30, y, SUB, "—", 12)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail — Incidents : SLA de prise en charge + acquittement", 22, False, "700")}

{panel(40, 72, 1100, 54, AMBER)}
{t(64, 105, INK, "SLA de prise en charge : 2 en attente · 1 en dépassement · 3 acquitté(s)", 14, False, "700")}

{panel(40, 150, 1100, 250, "#24324d")}
{t(64, 182, INK, "Incidents", 15, False, "700")}
<line x1="64" y1="198" x2="1116" y2="198" stroke="#2a3a57"/>
{t(cols[0], 222, SUB, "Référence", 11, False, "700")}{t(cols[1], 222, SUB, "Sév.", 11, False, "700")}{t(cols[2], 222, SUB, "Statut", 11, False, "700")}{t(cols[3], 222, SUB, "Notification", 11, False, "700")}{t(cols[4], 222, SUB, "Prise en charge", 11, False, "700")}
{rows_svg}
{t(64, 384, SUB, "Colonne « Prise en charge » visible pour un responder ; bouton seulement sur un incident ouvert (open/triage).", 11)}

{panel(40, 416, 1100, 64, CYAN)}
{t(64, 444, INK, "Côté serveur uniquement", 13, False, "700")}
{t(64, 468, SUB, "Le bouton relaie vers l'API : horodatage SLA posé, acteur tracé, audit écrit. 403 sans le rôle, 404 hors tenant.", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "incident-ack-portal.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
