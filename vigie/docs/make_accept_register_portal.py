#!/usr/bin/env python3
"""docs/screenshots/accept-register-portal.png : le registre des acceptations
rendu au portail (section sous la table des vulnerabilites)."""
import os
import cairosvg

W, H = 1180, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"
MONO = "DejaVu Sans Mono,monospace"


def panel(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


def badge(x, y, col, label):
    w = 14 + len(label) * 6.6
    return (f'<rect x="{x}" y="{y - 14}" width="{w:.0f}" height="20" rx="6" fill="{col}"/>'
            + t(x + 8, y, "#06101d", label, 11, False, "700"))


# (cve, composant, justification, approbateur, echeance, badge_col, badge_txt)
rows = [
    ("CVE-2026-0450", "nginx", "attente du correctif amont", "u-alpha", "28/12/2026", AMBER, "Expire bientôt"),
    ("CVE-2026-1337", "openssl", "correctif planifié au cycle", "u-alpha", "26/03/2027", GREEN, "Active"),
    ("CVE-2025-9001", "openssh", "risque résiduel accepté", "u-beta", "20/12/2026", RED, "Expirée (ré-entrée SLA)"),
]
rows_svg = ""
cols = [64, 220, 340, 600, 740, 860]
for i, r in enumerate(rows):
    y = 210 + i * 42
    rows_svg += t(cols[0], y, INK, r[0], 12, True)
    rows_svg += t(cols[1], y, SUB, r[1], 12)
    rows_svg += t(cols[2], y, SUB, r[2], 11)
    rows_svg += t(cols[3], y, SUB, r[3], 12, True)
    rows_svg += t(cols[4], y, SUB, r[4], 12, True)
    rows_svg += badge(cols[5], y, r[5], r[6])

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail — Vulnérabilités", 22, False, "700")}
{t(40, 74, SUB, "… (table des vulnérabilités priorisées) …", 13)}

{panel(40, 104, 1100, 300, "#24324d")}
{t(64, 138, INK, "Acceptations de risque", 17, False, "700")}
{t(64, 162, SUB, "Acceptations de risque en cours — triées par échéance (ce qui expire en tête)", 12)}
<line x1="64" y1="178" x2="1116" y2="178" stroke="#2a3a57"/>
{t(cols[0], 198, SUB, "CVE", 11, False, "700")}{t(cols[1], 198, SUB, "Composant", 11, False, "700")}{t(cols[2], 198, SUB, "Justification", 11, False, "700")}{t(cols[3], 198, SUB, "Approbateur", 11, False, "700")}{t(cols[4], 198, SUB, "Échéance", 11, False, "700")}{t(cols[5], 198, SUB, "Statut", 11, False, "700")}
{rows_svg}
{t(64, 356, SUB, "Statut porté par le TEXTE (accessibilité WCAG), la couleur n'est qu'un renfort.", 11)}
{t(64, 378, SUB, "Chargement résilient : si l'appel échoue, la page reste utilisable (pas d'erreur bloquante).", 11)}

{panel(40, 424, 1100, 56, CYAN)}
{t(64, 456, SUB, "Lecture seule, tenant-scopée (RLS). L'acceptation se fait sur la table ci-dessus ; ici on la SUIT dans le temps.", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "accept-register-portal.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
