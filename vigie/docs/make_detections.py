#!/usr/bin/env python3
"""docs/screenshots/detections.png : matrice de couverture ATT&amp;CK de la
bibliotheque de detection (content/sentinel_detections.py)."""
import os
import sys
import cairosvg

CONTENT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "content"))
sys.path.insert(0, CONTENT)
import sentinel_detections as det  # noqa: E402

cov = det.coverage()
by = cov["by_tactic"]

W, H = 1180, 616
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


# 14 colonnes (tactiques) sur deux rangees de 7.
cols, rows_n = 7, 2
cw, gap = 150, 12
x0, y0 = 40, 150
colh = 150
cells = ""
for i, s in enumerate(by):
    r = i // cols
    cc = i % cols
    x = x0 + cc * (cw + gap)
    y = y0 + r * (colh + 40)
    techs = s["techniques"]
    withpb = s["with_playbook"]
    border = GREEN if techs else RED
    cells += f'<rect x="{x}" y="{y}" width="{cw}" height="{colh}" rx="10" fill="{PANEL}" stroke="{border}"/>'
    cells += t(x + cw / 2, y + 22, SUB, s["tactic"], 11, True, "700", "middle")
    # libelle tactique (coupe)
    name = s["tactic_name"]
    if len(name) > 18:
        name = name[:17] + "…"
    cells += t(x + cw / 2, y + 40, INK, name, 10, False, "600", "middle")
    # grands chiffres : techniques
    cells += t(x + cw / 2, y + 86, INK, str(techs), 34, True, "700", "middle")
    cells += t(x + cw / 2, y + 104, SUB, "techniques", 9, False, "400", "middle")
    # barre de couverture playbook
    bar_w = cw - 24
    cells += f'<rect x="{x + 12}" y="{y + 118}" width="{bar_w}" height="10" rx="5" fill="#1f2b44"/>'
    if techs:
        fill = int(bar_w * withpb / techs)
        cells += f'<rect x="{x + 12}" y="{y + 118}" width="{fill}" height="10" rx="5" fill="{GREEN}"/>'
    cells += t(x + cw / 2, y + 142, SUB, f"{withpb}/{techs} playbook", 9, True, "400", "middle")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Bibliotheque de detection — couverture ATT&amp;CK", 22, False, "700")}
{t(40, 74, SUB, "content/sentinel_detections.py — catalogue cure, enrichit un ID MITRE brut en detection actionnable (tactique, severite, playbook).", 12)}

<rect x="40" y="92" width="1100" height="40" rx="8" fill="{PANEL}" stroke="{CYAN}"/>
{t(60, 117, INK, f"{cov['techniques_total']} techniques", 15, True, "700")}
{t(230, 117, SUB, f"· {cov['tactics_covered']}/{cov['tactics_total']} tactiques couvertes", 13)}
{t(470, 117, SUB, f"· {cov['techniques_with_playbook']} avec playbook de reponse", 13)}
{t(770, 117, AMBER, f"· {cov['detection_only']} detection-only (lacune suivie)", 13)}

{cells}

<rect x="40" y="520" width="1100" height="72" rx="10" fill="{PANEL}" stroke="{VIOLET}"/>
{t(60, 544, INK, "Honnete par conception", 13, False, "700")}
{t(60, 566, SUB, "Les 14 tactiques sont affichees, meme a zero technique (angle mort rouge). Les techniques sans playbook sont listees comme lacunes de", 11)}
{t(60, 582, SUB, "detection-engineering a combler. Mapping technique -> playbook DERIVE des playbooks livres (source unique). Deterministe, teste (15 cas).", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "detections.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
