#!/usr/bin/env python3
"""docs/screenshots/discovery_burst.png : 9e chaine de correlation XDR T1087/TA0007
(rafale de reconnaissance sur hote) - l'attaquant cartographie l'hote avant la suite."""
import os
import cairosvg

W, H = 1180, 470
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


# evenements bruts (hote srv12) -> une CATEGORIE de decouverte chacun
evs = [
    ("whoami", "comptes"),
    ("systeminfo", "systeme"),
    ("ipconfig /all", "reseau"),
]
rr = ""
y = 168
for cmd, cat in evs:
    rr += t(70, y, AMBER, cmd, 11, True, "700")
    rr += t(350, y, SUB, f"-> {cat}", 10.5, True)
    y += 30

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Nouvelle chaine XDR : rafale de reconnaissance sur hote (T1087)", 22, False, "700")}
{t(40, 72, SUB, "Apres un acces, l'attaquant cartographie l'hote (comptes, systeme, reseau...). On ne derive T1087 que sur PLUSIEURS categories distinctes de decouverte, meme hote.", 11.3)}

{box(48, 120, 560, 200, AMBER)}
{t(70, 146, AMBER, "Evenements bruts (hote srv12, fenetre 300s)", 12, False, "700")}
{rr}
{t(70, 268, SUB, "Comptage par CATEGORIE : whoami et net user", 10.3, True)}
{t(70, 284, SUB, "relevent tous deux de \u00ab comptes \u00bb et comptent pour une.", 10.3, True)}
{t(70, 306, GREEN, "3 categories DISTINCTES >= seuil (3)", 11, True, "700")}

{box(624, 120, 512, 200, GREEN)}
{t(646, 146, GREEN, "Detection correlee emise", 12, False, "700")}
{t(646, 174, INK, "mitre : T1087   tactic : TA0007", 11.5, True, "700")}
{t(646, 196, SUB, "severite : medium   rule_id : discovery", 10.5, True)}
{t(646, 220, SUB, "\"reconnaissance sur hote : srv12 -> 3 categories", 10.3, True)}
{t(646, 236, SUB, " distinctes en 300s (comptes, systeme,", 10.3, True)}
{t(646, 252, SUB, " reseau)\"", 10.3, True)}
{t(646, 278, VIOLET, "-> mappe TA0007 dans la couverture ATT&amp;CK", 10.6, True, "700")}
{t(646, 298, SUB, "   du portail (visible de bout en bout)", 10.3, True)}

{box(48, 336, 1088, 54, CYAN)}
{t(72, 358, INK, "Honnete \u00ab requiert N categories \u00bb", 12.5, False, "700")}
{t(72, 378, SUB, "Une commande d'admin isolee est du bruit legitime -> silencieux. Seule l'accumulation de categories distinctes, meme hote, cloisonnee par tenant, declenche.", 10.8)}

{box(48, 402, 1088, 48, VIOLET)}
{t(72, 431, SUB, "Non-regression : 170 tests Scale (dont 5 nouveaux). Moteur de correlation : 9 chaines, 9 detecteurs au bus. v4.38.84.", 10.8)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "discovery_burst.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
