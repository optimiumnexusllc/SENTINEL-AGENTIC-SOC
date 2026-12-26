#!/usr/bin/env python3
"""docs/screenshots/audit-portal.png : la piste d'audit rendue dans la page
Administration du portail (section reservee admin)."""
import os
import cairosvg

W, H = 1180, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, VIOLET = "#22D3EE", "#22C55E", "#A78BFA"
INFO = "#60A5FA"
MONO = "DejaVu Sans Mono,monospace"


def panel(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


def badge(x, y, label):
    w = 14 + len(label) * 7.0
    return (f'<rect x="{x}" y="{y - 14}" width="{w:.0f}" height="20" rx="6" fill="{INFO}"/>'
            + t(x + 8, y, "#06101d", label, 11, True, "700"))


# (horodatage, acteur, action, cible, detail)
rows = [
    ("26/12 10:17", "u-alpha", "risk_accept", "vulnerability", '{"id":"v1","reason":"planifié"}'),
    ("26/12 10:12", "u-alpha", "vuln_recompute", "vulnerability", "—"),
    ("26/12 09:58", "u-alpha", "soar_block_ip", "incident", '{"ip":"203.0.113.5"}'),
]
cols = [64, 190, 320, 560, 720]
rows_svg = ""
for i, r in enumerate(rows):
    y = 210 + i * 40
    rows_svg += t(cols[0], y, SUB, r[0], 12, True)
    rows_svg += t(cols[1], y, SUB, r[1], 12, True)
    rows_svg += badge(cols[2], y, r[2])
    rows_svg += t(cols[3], y, SUB, r[3], 12, True)
    rows_svg += t(cols[4], y, SUB, r[4], 11, True)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail — Administration", 22, False, "700")}
{t(40, 74, SUB, "Profil réglementaire · Enrôlement d'agents · Agents enrôlés · …", 13)}

{panel(40, 104, 1100, 300, "#24324d")}
{t(64, 138, INK, "Piste d'audit", 17, False, "700")}
{t(64, 162, SUB, "Actions à effet sur votre organisation (recalcul, acceptations, réponses SOAR…), 100 plus récentes.", 12)}
<line x1="64" y1="178" x2="1116" y2="178" stroke="#2a3a57"/>
{t(cols[0], 198, SUB, "Horodatage", 11, False, "700")}{t(cols[1], 198, SUB, "Acteur", 11, False, "700")}{t(cols[2], 198, SUB, "Action", 11, False, "700")}{t(cols[3], 198, SUB, "Cible", 11, False, "700")}{t(cols[4], 198, SUB, "Détail", 11, False, "700")}
{rows_svg}
{t(64, 352, SUB, "Détail JSON borné (lecture humaine, pas de débordement) ; horodatage localisé.", 11)}
{t(64, 374, SUB, "Section visible seulement si le chargement admin réussit : un non-admin voit l'avertissement de rôle.", 11)}

{panel(40, 424, 1100, 56, GREEN)}
{t(64, 456, SUB, "Même garanties qu'au backend : append-only, tenant-scopé (RLS), réservé admin. Le client ne fait que lire et afficher.", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "audit-portal.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
