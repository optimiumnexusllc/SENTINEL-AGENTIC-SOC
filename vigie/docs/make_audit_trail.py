#!/usr/bin/env python3
"""docs/screenshots/audit-trail.png : lecture de la piste d'audit tenant —
append-only, RLS, role admin, filtrable. GET /audit."""
import os
import cairosvg

W, H = 1180, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def panel(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


# (horodatage, acteur, action, cible)
rows = [
    ("10:17:04", "u-alpha", "risk_accept", "vulnerability", VIOLET),
    ("10:12:51", "u-alpha", "vuln_recompute", "vulnerability", CYAN),
    ("09:58:30", "u-alpha", "soar_block_ip", "incident", AMBER),
    ("09:41:12", "u-alpha", "risk_accept", "vulnerability", VIOLET),
]
rows_svg = ""
for i, (ts, by, act, tgt, col) in enumerate(rows):
    y = 182 + i * 38
    rows_svg += t(64, y, SUB, ts, 12, True)
    rows_svg += t(170, y, SUB, by, 12, True)
    rows_svg += f'<rect x="300" y="{y - 14}" width="{14 + len(act) * 7.2:.0f}" height="20" rx="6" fill="{col}"/>'
    rows_svg += t(308, y, "#06101d", act, 11, True, "700")
    rows_svg += t(540, y, SUB, tgt, 12, True)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Piste d'audit — qui a fait quoi, quand (lecture enfin possible)", 20, False, "700")}
{t(40, 72, CYAN, "GET /audit (rôle admin) — journal append-only, tenant-scopé, du plus récent au plus ancien", 13)}

{panel(40, 100, 680, 300, "#24324d")}
{t(64, 132, SUB, "horodatage", 11, False, "700")}{t(170, 132, SUB, "acteur", 11, False, "700")}{t(300, 132, SUB, "action", 11, False, "700")}{t(540, 132, SUB, "cible", 11, False, "700")}
<line x1="64" y1="146" x2="700" y2="146" stroke="#2a3a57"/>
{rows_svg}
{t(64, 352, SUB, "Filtrable : /audit?action=risk_accept  ·  pagination bornée (défaut 50, max 200).", 11)}
{t(64, 374, SUB, "detail JSON par entrée (ex. {id, until, reason} pour une acceptation).", 11, True)}

{panel(740, 100, 400, 300, GREEN)}
{t(764, 132, INK, "Garanties", 14, False, "700")}
{t(764, 164, GREEN, "✔ Append-only", 12, False, "700")}
{t(786, 184, SUB, "UPDATE/DELETE révoqués même", 11)}
{t(786, 202, SUB, "au rôle applicatif", 11)}
{t(764, 230, GREEN, "✔ Tenant-scopé (RLS)", 12, False, "700")}
{t(786, 250, SUB, "un admin ne voit QUE l'activité", 11)}
{t(786, 268, SUB, "de son organisation", 11)}
{t(764, 296, GREEN, "✔ Réservé admin", 12, False, "700")}
{t(786, 316, SUB, "donnée d'activité sensible ;", 11)}
{t(786, 334, SUB, "analyst -> 403", 11)}
{t(764, 364, GREEN, "✔ Indexé (tenant_id, at DESC)", 11, False, "700")}

{panel(40, 412, 1100, 76, CYAN)}
{t(64, 446, INK, "Valeur conformité", 13, False, "700")}
{t(64, 470, SUB, "On écrivait déjà l'audit (recompute, SOAR, acceptation) ; on peut désormais le LIRE — une piste d'audit", 12)}
{t(64, 486, SUB, "qu'on ne peut pas consulter n'a aucune valeur probante. Le client voit et exporte sa propre activité.", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "audit-trail.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
