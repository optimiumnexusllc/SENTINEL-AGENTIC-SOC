#!/usr/bin/env python3
"""docs/screenshots/active_campaigns.png : tuile analyste « Campagnes d'attaque actives »
(GET /dashboard/attack-persistence) — chaines PERSISTANTES, meme source que la penalite de
scorecard. Etat vide explicite et rassurant. v4.38.38."""
import os
import cairosvg

W, H = 1180, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#F87171", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{fill}" stroke="{accent}"/>'


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{esc(s)}</text>')


# Campagnes persistantes (exemple tenant) : technique, duree, detections, derniere vue.
rows = [
    ("T1110", "2 j", "4 detection(s)", "derniere 15/06 10:00"),
    ("T1041", "9 j", "3 detection(s)", "derniere 15/06 09:12"),
]
rr = ""
y = 196
for tech, span, cnt, last in rows:
    rr += f'<rect x="64" y="{y-20}" width="1052" height="30" rx="6" fill="#0b1220" stroke="{RED}" stroke-width="1"/>'
    rr += f'<rect x="64" y="{y-20}" width="4" height="30" fill="{RED}"/>'
    rr += t(84, y, RED, tech, 13, True, "700")
    rr += t(200, y, INK, span, 11.5, True, "600")
    rr += t(300, y, SUB, cnt, 11)
    rr += t(520, y, SUB, last, 11, True)
    y += 40

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Tuile analyste : campagnes d'attaque actives", 22, False, "700")}
{t(40, 74, SUB, "GET /dashboard/attack-persistence — meme controle deterministe que la penalite de scorecard, expose en detail pour prioriser.", 11.5)}

{box(40, 96, 1100, 184, RED)}
{t(64, 124, INK, "Campagnes d'attaque actives — 2", 15, False, "700")}
{t(64, 146, SUB, "technique ATT&CK parente · duree couverte · nb de detections · derniere vue (le sens par le texte, jamais la couleur seule)", 10.3)}
{rr}
{t(64, 268, SUB, "Persistante = >= 2 signaux, ecart premiere->derniere >= 24 h, derniere < 7 j. Horodatages tires de aware_at (sans -> ignore).", 10)}

{box(40, 300, 540, 110, GREEN)}
{t(64, 326, INK, "Etat vide : explicite et rassurant", 13, False, "700")}
{t(64, 356, GREEN, "Aucune campagne d'attaque persistante active.", 12.5)}
{t(64, 384, SUB, "Non masque : l'analyste veut savoir qu'aucune campagne", 10.3)}
{t(64, 400, SUB, "ne court, autant que l'inverse.", 10.3)}

{box(600, 300, 540, 110, CYAN)}
{t(624, 326, INK, "Boucle de persistance, de bout en bout", 13, False, "700")}
{t(624, 352, SUB, "moteur (bornes first/last) -> agregat chain_persistence", 10.3, True)}
{t(624, 370, SUB, "-> penalite scorecard (-6/chaine) -> TUILE analyste", 10.3, True)}
{t(624, 392, SUB, "Contrat OpenAPI a jour, cloisonnement tenant (RLS).", 10.3)}

{box(40, 424, 1100, 56, VIOLET)}
{t(64, 450, INK, "L'IA propose, le code verifie", 12.5, False, "700")}
{t(64, 470, SUB, "Une campagne n'apparait que si le controle deterministe la prouve soutenue ET active. Non-regression : API 435, RLS 19, portail 217. v4.38.38.", 10.3)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "active_campaigns.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
