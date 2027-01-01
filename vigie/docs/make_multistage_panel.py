#!/usr/bin/env python3
"""docs/screenshots/multistage_campaigns.png : tuile portail « Campagnes multi-techniques »
-- la largeur d'attaque cote Vigie (pont depuis le moteur Scale). v4.38.63."""
import os
import cairosvg

W, H = 1180, 380
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, RED = "#22D3EE", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>')


rows = [
    ("203.0.113.5", "3 techniques distinctes - sur 2 j - 4 signaux", "T1021 - T1068 - T1078"),
    ("198.51.100.23", "3 techniques distinctes - sur 5 j - 6 signaux", "T1053 - T1078 - T1486"),
]
ry = 182
body = ""
for ip, detail, techs in rows:
    body += box(60, ry, 1060, 64, "#24324a", "#0b1220")
    body += f'<rect x="60" y="{ry}" width="3" height="64" fill="{RED}"/>'
    body += t(80, ry + 26, INK, ip, 13, True, "700")
    body += t(320, ry + 26, SUB, detail, 11.5)
    body += t(80, ry + 48, SUB, techs, 11, True)
    ry += 74

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail : campagnes multi-techniques (largeur d'attaque)", 21, False, "700")}
{t(40, 72, SUB, "Complement des campagnes PERSISTANTES (duree) : ici la LARGEUR -- combien de techniques ATT&CK distinctes visent une meme entite (IP source).", 10.6)}
{t(40, 90, SUB, "Une entite frappee par >= 3 techniques distinctes = campagne multi-techniques. Meme source SENTINEL et meme controle que l'endpoint attack-breadth.", 10.6)}

{box(40, 150, 1100, 170, CYAN)}
{t(60, 174, CYAN, "Campagnes multi-techniques -- 2", 12.5, False, "700")}
{body}

{t(40, 352, SUB, "Analogue plateforme de kill_chain_progression (Scale). Une technique repetee compte une fois. Cloisonne RLS. API 486, portail 249. v4.38.63.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "multistage_campaigns.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
