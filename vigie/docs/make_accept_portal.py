#!/usr/bin/env python3
"""docs/screenshots/accept-portal.png : acceptation de risque depuis le portail —
formulaire par ligne (responder), justification + echeance, resultat reflete."""
import os
import cairosvg

W, H = 1180, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def panel(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


# ligne de table (cve, composant, priorite, etat, couleur_prio)
rows = [
    ("CVE-2026-1337", "openssl", "P1", RED, "open"),
    ("CVE-2026-0450", "nginx", "P3", CYAN, "open"),
]
rows_svg = ""
for i, (cve, comp, prio, col, st) in enumerate(rows):
    y = 150 + i * 40
    rows_svg += t(64, y, INK, cve, 12, True)
    rows_svg += t(250, y, SUB, comp, 12)
    rows_svg += f'<rect x="360" y="{y - 14}" width="34" height="20" rx="5" fill="{col}"/>'
    rows_svg += t(369, y, "#06101d", prio, 11, False, "700")
    rows_svg += t(430, y, SUB, st, 12, True)
    rows_svg += t(520, y, VIOLET, "▸ Accepter le risque", 12, False, "700")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Acceptation de risque depuis le portail — un geste responder, borné et tracé", 20, False, "700")}
{t(40, 72, CYAN, "Page Vulnérabilités : chaque ligne ouverte propose « Accepter le risque » (rôle responder)", 13)}

{panel(40, 96, 700, 190, "#24324d")}
{t(64, 124, INK, "Vulnérabilités priorisées", 13, False, "700")}
{rows_svg}
{t(64, 258, SUB, "La colonne n'apparaît qu'avec le droit ; seul un état ouvert est acceptable.", 11)}

{panel(760, 96, 380, 300, VIOLET)}
{t(784, 124, INK, "Formulaire (déplié)", 13, False, "700")}
{t(784, 152, SUB, "Justification", 12)}
<rect x="784" y="162" width="330" height="48" rx="6" fill="#0e1b33" stroke="#2a3a57"/>
{t(796, 182, INK, "correctif planifié au prochain", 11)}
{t(796, 200, INK, "cycle de maintenance", 11)}
{t(784, 236, SUB, "Échéance", 12)}
<rect x="784" y="246" width="330" height="30" rx="6" fill="#0e1b33" stroke="#2a3a57"/>
{t(796, 266, INK, "2027-03-26", 12, True)}
<rect x="784" y="296" width="200" height="34" rx="8" fill="{VIOLET}"/>
{t(812, 318, "#0b1220", "Accepter (borné)", 13, False, "700")}
{t(784, 360, SUB, "Validation (≥ 8 car., ≤ 365 j)", 11)}
{t(784, 378, SUB, "assurée par l'API, pas le client.", 11)}

{panel(40, 310, 700, 86, GREEN)}
{t(64, 340, INK, "Après acceptation", 13, False, "700")}
<rect x="64" y="354" width="650" height="30" rx="7" fill="#12261a" stroke="{GREEN}"/>
{t(78, 374, INK, "Risque accepté : sort du SLA jusqu'à l'échéance, puis y ré-entre.", 12)}

{panel(40, 410, 1100, 86, CYAN)}
{t(64, 440, INK, "Cohérence bout en bout", 13, False, "700")}
{t(64, 468, SUB, "Le portail relaie ; l'API valide, borne, trace l'approbateur et fait ré-entrer la vuln au SLA à l'expiration.", 12)}
{t(64, 488, SUB, "404 hors tenant (pas de fuite) ; 400 si justification/échéance invalide — messages reflétés à l'opérateur.", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "accept-portal.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
