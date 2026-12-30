#!/usr/bin/env python3
"""docs/screenshots/nature_filter.png : filtre par nature d'atteinte en tete de la liste des
incidents, avec compteurs ; filtre les lignes deja chargees (aucune requete supplementaire)."""
import os
import cairosvg

W, H = 1180, 420
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


def chip(x, y, label, active):
    w = 18 + len(label) * 7.2
    stroke = VIOLET if active else "#24324a"
    col = INK if active else SUB
    s = f'<rect x="{x}" y="{y}" width="{w:.0f}" height="26" rx="13" fill="none" stroke="{stroke}"/>'
    s += t(x + w / 2, y + 17, col, label, 11, False, "600" if active else "400", "middle")
    return s, w


# Barre de filtres.
chips = [("Toutes (12)", False), ("Confidentialite (5)", False),
         ("Disponibilite (4)", True), ("Integrite (3)", False)]
bar = ""
cx = 60
for label, active in chips:
    c, w = chip(cx, 150, label, active)
    bar += c
    cx += w + 12

# Lignes filtrees (disponibilite).
rows = [("INC-2041", "S1", "open", "disponibilite"),
        ("INC-2033", "S2", "triage", "disponibilite"),
        ("INC-2018", "S2", "open", "disponibilite"),
        ("INC-2004", "S3", "contained", "disponibilite")]
body = ""
y = 232
for ref, sev, st, nature in rows:
    body += t(60, y, INK, ref, 11, True)
    body += t(230, y, INK, sev, 11, True)
    body += t(350, y, INK, st, 11, True)
    body += t(470, y, GREEN, "Oui", 11, True)
    nx = 504
    body += f'<rect x="{nx}" y="{y - 12}" width="{10 + len(nature) * 6.2:.0f}" height="18" rx="9" fill="none" stroke="{VIOLET}"/>'
    body += t(nx + 6, y, VIOLET, nature, 9.5, True)
    y += 36

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Filtrer les incidents par nature d'atteinte", 22, False, "700")}
{t(40, 72, SUB, "Une barre de filtres (avec compteurs) en tete de la liste : revue ciblee par confidentialite, disponibilite ou integrite.", 12)}
{t(60, 134, SUB, "Filtrer par nature d'atteinte", 11, False, "700")}
{bar}
<rect x="40" y="190" width="1100" height="176" rx="12" fill="{PANEL}" stroke="#24324a"/>
{t(60, 212, SUB, "Reference        Severite     Statut         Donnees perso.", 10.5, True, "700")}
<line x1="56" y1="220" x2="1124" y2="220" stroke="#24324a"/>
{body}
{t(40, 398, SUB, "Filtre cote client sur les donnees deja chargees (aucune requete en plus) ; seules les natures presentes sont proposees. Boutons accessibles (aria-pressed). Portail 180.", 10.5)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "nature_filter.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
