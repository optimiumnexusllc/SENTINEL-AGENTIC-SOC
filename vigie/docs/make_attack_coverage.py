#!/usr/bin/env python3
"""docs/screenshots/attack_coverage.png : couverture ATT&CK du tenant -- les tactiques de la
chaine d'attaque (ordre kill-chain), les actives mises en avant avec le nombre de detections."""
import os
import cairosvg

W, H = 1180, 396
BG, PANEL, INK, SUB = "#0b1220", "#0e1626", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED, DIM = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171", "#6b7a8f"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


# Tactiques dans l'ordre kill-chain : (libelle, observees par le tenant, DETECTABLES par la
# plateforme -- capacite reelle lue de attack-capability.json, source unique generee).
tactics = [
    ("Acces initial", 2, 8), ("Execution", 0, 8), ("Persistance", 1, 5), ("Elevation", 3, 3),
    ("Evasion", 0, 6), ("Identifiants", 4, 10), ("Decouverte", 0, 5), ("Lateral", 2, 5),
    ("Collecte", 0, 6), ("C2", 0, 5), ("Exfiltration", 1, 5), ("Impact", 2, 6),
]
cells = ""
x, y = 40, 150
cw, ch, gap = 86, 72, 6
for label, n, cap in tactics:
    active = n > 0
    stroke = RED if active else "#24324a"
    fill = "#1a1016" if active else PANEL
    col = INK if active else DIM
    cells += f'<rect x="{x}" y="{y}" width="{cw}" height="{ch}" rx="8" fill="{fill}" stroke="{stroke}"/>'
    cells += t(x + cw / 2, y + 22, col, label, 10, False, "600", "middle")
    shown = f"{n} / {cap}" if active else f"\u2014 / {cap}"
    cells += t(x + cw / 2, y + 48, col if active else DIM, shown, 14, True, "700", "middle")
    cells += t(x + cw / 2, y + 64, SUB, "obs / det.", 7.5, True, "400", "middle")
    x += cw + gap

active_n = sum(1 for _, n, _cap in tactics if n > 0)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Couverture ATT&amp;CK : jusqu'ou l'adversaire a progresse", 22, False, "700")}
{t(40, 72, SUB, "Chaque tactique affiche l'OBSERVE du tenant sur le DETECTABLE de la plateforme (obs / det.) : on situe l'attaque ET la profondeur", 12)}
{t(40, 92, SUB, "de couverture. Ex. Identifiants 4 / 10 : 4 detections observees sur 10 techniques que la plateforme sait voir.", 12)}
{t(40, 134, INK, f"Chaine d'attaque ATT&amp;CK -- {active_n} tactiques actives sur 12 (observe / detectable)", 13, False, "700")}
{cells}
{t(40, 266, SUB, "Le DETECTABLE vient de attack-capability.json, EXPORTE du catalogue (source unique, garde anti-derive CI) ; l'OBSERVE des", 11)}
{t(40, 286, SUB, "detections correlees du tenant. Une technique inconnue n'est comptee nulle part (aucune invention). Le sens passe par le texte.", 11)}
{t(40, 330, VIOLET, "On ne lit plus seulement « ou » l'adversaire est passe, mais « sur combien » de techniques detectables -- la profondeur reelle.", 11, False, "700")}
{t(40, 352, AMBER, "Priorite detection-engineering : renforcer « Reconnaissance » (2 techniques detectables) -- la tactique la moins couverte en capacite.", 11, False, "700")}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "attack_coverage.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
