#!/usr/bin/env python3
"""docs/screenshots/attack_coverage.png : couverture ATT&CK du tenant -- les tactiques de la
chaine d'attaque (ordre kill-chain), les actives mises en avant avec le nombre de detections."""
import os
import cairosvg

W, H = 1180, 380
BG, PANEL, INK, SUB = "#0b1220", "#0e1626", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED, DIM = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171", "#6b7a8f"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


# Tactiques dans l'ordre kill-chain (avec nombre de detections ; 0 = inactive).
tactics = [
    ("Acces initial", 2), ("Execution", 0), ("Persistance", 1), ("Elevation", 3),
    ("Evasion", 0), ("Identifiants", 4), ("Decouverte", 0), ("Lateral", 2),
    ("Collecte", 0), ("C2", 0), ("Exfiltration", 1), ("Impact", 2),
]
cells = ""
x, y = 40, 150
cw, ch, gap = 86, 68, 6
for label, n in tactics:
    active = n > 0
    stroke = RED if active else "#24324a"
    fill = "#1a1016" if active else PANEL
    col = INK if active else DIM
    cells += f'<rect x="{x}" y="{y}" width="{cw}" height="{ch}" rx="8" fill="{fill}" stroke="{stroke}"/>'
    # libelle sur 1-2 lignes
    cells += t(x + cw / 2, y + 24, col, label, 10, False, "600", "middle")
    cells += t(x + cw / 2, y + 52, col if active else DIM, str(n) if active else "\u2014", 18, True, "700", "middle")
    x += cw + gap

active_n = sum(1 for _, n in tactics if n > 0)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Couverture ATT&amp;CK : jusqu'ou l'adversaire a progresse", 22, False, "700")}
{t(40, 72, SUB, "Les detections correlees du tenant, projetees sur les tactiques de la chaine d'attaque (ordre kill-chain). Les tactiques", 12)}
{t(40, 92, SUB, "actives sont mises en avant avec le nombre de detections -- on lit d'un coup d'oeil l'etendue de l'attaque.", 12)}
{t(40, 134, INK, f"Chaine d'attaque ATT&amp;CK -- {active_n} tactiques actives sur 12", 13, False, "700")}
{cells}
{t(40, 262, SUB, "Carte technique -&gt; tactique GENEREE depuis le catalogue (source unique) ; une technique inconnue n'est comptee nulle part", 11)}
{t(40, 282, SUB, "(aucune invention). Les sous-techniques heritent de leur technique parente. Le sens passe par le texte (libelle + compteur).", 11)}
{t(40, 326, VIOLET, "Ici : Acces initial, Persistance, Elevation, Identifiants, Lateral, Exfiltration, Impact -- une kill chain quasi complete.", 11, False, "700")}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "attack_coverage.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
