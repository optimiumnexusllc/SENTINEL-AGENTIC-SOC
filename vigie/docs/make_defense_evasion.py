#!/usr/bin/env python3
"""docs/screenshots/defense_evasion.png : nouvelle chaine de correlation XDR T1562/TA0005
(alteration des defenses) - aveuglement du SOC avant l'impact. v4.38.18."""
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


# evenements bruts (hote web01) -> une action distincte chacun
evs = [
    ("ufw disable", "pare-feu ufw desactive"),
    ("systemctl stop auditd", "audit desactive"),
    ("wevtutil cl Security", "journaux windows effaces"),
]
rr = ""
y = 168
for cmd, label in evs:
    rr += t(70, y, AMBER, cmd, 11, True, "700")
    rr += t(350, y, SUB, f"-> {label}", 10.5, True)
    y += 30

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Nouvelle chaine XDR : alteration des defenses (T1562)", 22, False, "700")}
{t(40, 72, SUB, "Un attaquant aveugle le SOC avant l'impact (coupe pare-feu/EDR/audit, efface les journaux). On ne derive T1562 que sur PLUSIEURS actions distinctes, meme hote.", 11.3)}

{box(48, 120, 560, 200, AMBER)}
{t(70, 146, AMBER, "Evenements bruts (hote web01, fenetre 300s)", 12, False, "700")}
{rr}
{t(70, 268, SUB, "Comptage par ETIQUETTE : deux variantes d'une meme", 10.3, True)}
{t(70, 284, SUB, "action (systemctl/service auditd) ne comptent qu'une.", 10.3, True)}
{t(70, 306, GREEN, "3 actions DISTINCTES >= seuil (2)", 11, True, "700")}

{box(624, 120, 512, 200, GREEN)}
{t(646, 146, GREEN, "Detection correlee emise", 12, False, "700")}
{t(646, 174, INK, "mitre : T1562   tactic : TA0005", 11.5, True, "700")}
{t(646, 196, SUB, "severite : high   rule_id : defense_evasion", 10.5, True)}
{t(646, 220, SUB, "\"alteration des defenses : web01 -> 3 actions", 10.3, True)}
{t(646, 236, SUB, " distinctes en 300s (audit desactive,", 10.3, True)}
{t(646, 252, SUB, " journaux windows effaces, pare-feu ufw ...)\"", 10.3, True)}
{t(646, 278, VIOLET, "-> mappe TA0005 dans la couverture ATT&amp;CK", 10.6, True, "700")}
{t(646, 298, SUB, "   du portail (visible de bout en bout)", 10.3, True)}

{box(48, 336, 1088, 54, CYAN)}
{t(72, 358, INK, "Honnete \u00ab requiert N signaux \u00bb", 12.5, False, "700")}
{t(72, 378, SUB, "Une coupure isolee peut etre une operation legitime -> silencieux. Seule l'accumulation d'actions distinctes, meme hote, cloisonnee par tenant, declenche.", 10.8)}

{box(48, 402, 1088, 48, VIOLET)}
{t(72, 431, SUB, "Non-regression : 10 tests (9 unitaires + 1 bout-en-bus). Moteur de correlation : 7 chaines, Scale 139 tests. v4.38.18.", 10.8)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "defense_evasion.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
