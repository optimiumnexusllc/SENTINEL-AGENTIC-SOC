#!/usr/bin/env python3
"""docs/screenshots/dossier_nature.png : le dossier reglementaire qualifie la nature de
l'atteinte (confidentialite/disponibilite/integrite) et donne la consigne de redaction."""
import os
import cairosvg

W, H = 1180, 430
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Dossier reglementaire : la nature de l'atteinte guide la notification", 22, False, "700")}
{t(40, 72, SUB, "Persistee sur l'incident (colonne breach_nature) et derivee de la technique ATT&amp;CK, la nature oriente la redaction art. 33.", 12)}

<rect x="40" y="96" width="1100" height="300" rx="12" fill="{PANEL}" stroke="#24324a"/>
{t(64, 132, INK, "Dossier de notification reglementaire", 15, False, "700")}

{t(64, 168, SUB, "Incident", 11)}
{t(260, 168, INK, "SENTINEL-T1486-na", 11, True)}
{t(64, 192, SUB, "Severite", 11)}
{t(260, 192, INK, "S1", 11, True)}
{t(64, 216, SUB, "Regimes applicables", 11)}
{t(260, 216, INK, "3 (RGPD art. 33, NIS2, DORA)", 11, True)}
{t(64, 240, SUB, "Nature de l'atteinte", 11, False, "700")}
{t(260, 240, RED, "Disponibilite (destruction / chiffrement)", 11, True, "700")}

<rect x="64" y="262" width="1052" height="58" rx="8" fill="#0b1c22" stroke="{CYAN}"/>
{t(84, 286, CYAN, "Consigne de redaction", 11, False, "700")}
{t(84, 306, SUB, "Atteinte a la disponibilite (destruction/chiffrement) : evaluer la perte irreversible et la restauration depuis une sauvegarde saine.", 10.5)}

{t(64, 350, SUB, "Libelles par nature : Confidentialite (divulgation) · Disponibilite (chiffrement) · Integrite (alteration).", 10.5)}
{t(64, 372, SUB, "Guide l'analyste, ne remplace pas l'appreciation juridique (disclaimer). API 390, portail 177.", 10.5)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "dossier_nature.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
