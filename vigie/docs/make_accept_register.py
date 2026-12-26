#!/usr/bin/env python3
"""docs/screenshots/accept-register.png : registre des acceptations de risque,
audite et statut (active / expiring_soon / expired). GET /vulnerabilities/accepted."""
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


# (cve, approbateur, echeance, statut, couleur)
rows = [
    ("CVE-2026-1337", "u-alpha", "2027-03-26", "active", GREEN),
    ("CVE-2026-0450", "u-alpha", "2026-12-28", "expiring_soon", AMBER),
    ("CVE-2025-9001", "u-beta", "2026-12-20", "expired", RED),
]
rows_svg = ""
for i, (cve, by, until, st, col) in enumerate(rows):
    y = 168 + i * 42
    rows_svg += t(64, y, INK, cve, 12, True)
    rows_svg += t(250, y, SUB, by, 12, True)
    rows_svg += t(400, y, SUB, until, 12, True)
    rows_svg += f'<rect x="540" y="{y - 15}" width="150" height="22" rx="6" fill="{col}"/>'
    rows_svg += t(556, y, "#06101d", st, 11, True, "700")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Registre des acceptations de risque — tracé, auditable, jamais perdu de vue", 20, False, "700")}
{t(40, 72, CYAN, "GET /vulnerabilities/accepted (RLS) — qui a accepté quoi, pourquoi, jusqu'à quand, avec le statut", 13)}

{panel(40, 96, 740, 260, "#24324d")}
{t(64, 126, SUB, "CVE", 12, True, "700")}{t(250, 126, SUB, "approbateur", 12, True, "700")}{t(400, 126, SUB, "échéance", 12, True, "700")}{t(540, 126, SUB, "statut", 12, True, "700")}
<line x1="64" y1="138" x2="760" y2="138" stroke="#2a3a57"/>
{rows_svg}
{t(64, 320, SUB, "Trié par échéance croissante : ce qui expire bientôt remonte en tête.", 11)}
{t(64, 340, SUB, "expired = l'acceptation a expiré, la vulnérabilité a RÉ-ENTRÉ dans le SLA.", 11)}

{panel(800, 96, 340, 260, GREEN)}
{t(824, 126, INK, "Audité (même transaction)", 13, False, "700")}
{t(824, 158, SUB, "audit_log :", 12, True)}
{t(824, 182, INK, "action: risk_accept", 11, True)}
{t(824, 204, INK, "actor:  u-alpha (sub)", 11, True)}
{t(824, 226, INK, "detail: {id, until, reason}", 11, True)}
{t(824, 262, SUB, "L'écriture d'audit et l'UPDATE", 11)}
{t(824, 280, SUB, "committent ensemble : pas", 11)}
{t(824, 298, SUB, "d'acceptation sans trace,", 11)}
{t(824, 316, SUB, "pas de trace sans acceptation.", 11)}

{panel(40, 372, 1100, 64, AMBER)}
{t(64, 402, INK, "Fenêtre alignée", 13, False, "700")}
{t(64, 422, SUB, "expiring_soon = échéance dans &lt; 72 h (même fenêtre que le SLA) : renouveler avec justification, ou corriger.", 12)}

{panel(40, 452, 1100, 62, CYAN)}
{t(64, 482, INK, "Isolation", 13, False, "700")}
{t(64, 502, SUB, "Tenant-scopé (RLS) : un tenant ne voit que ses propres acceptations ; aucune fuite inter-tenant.", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "accept-register.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
