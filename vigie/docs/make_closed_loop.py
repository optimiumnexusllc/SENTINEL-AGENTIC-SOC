#!/usr/bin/env python3
"""docs/screenshots/closed_loop.png : la boucle inter-produits COMPLETE —
d'un echec d'auth brut jusqu'a l'alerte webhook chez le client, cloisonnee."""
import os
import cairosvg

W, H = 1180, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


def arrow(x1, y1, x2, y2, col=CYAN):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="2.2" marker-end="url(#a)"/>'


# 8 etapes, deux rangees (SENTINEL puis Vigie), serpentin.
steps = [
    ("1 echec d'auth", "10 connecteurs -> OCSF", CYAN, "SENTINEL"),
    ("events.&lt;tenant&gt;", "bus cloisonne", VIOLET, "SENTINEL"),
    ("correler", "T1110 -> T1110.003", AMBER, "SENTINEL"),
    ("detections.&lt;tenant&gt;", "sous-technique prouvee", RED, "SENTINEL"),
    ("forwarder", "POST /ingest/detection", GREEN, "pont"),
    ("incident + SOAR", "S2 -> pb-brute-force", AMBER, "VIGIE"),
    ("notification", "incident_critique_ouvert", VIOLET, "VIGIE"),
    ("webhook signe", "HMAC -> endpoint client", CYAN, "VIGIE"),
]
bw, bh, gap = 258, 62, 20
positions = []
for i in range(8):
    row = 0 if i < 4 else 1
    col = i if i < 4 else 7 - i
    x = 40 + col * (bw + gap)
    y = 120 + row * 150
    positions.append((x, y))

nodes = ""
for i, (name, detail, color, lane) in enumerate(steps):
    x, y = positions[i]
    nodes += box(x, y, bw, bh, color)
    nodes += t(x + 14, y + 25, INK, f"{i+1}. {name}", 12, name.endswith(";"), "700")
    nodes += t(x + 14, y + 45, SUB, detail, 9.5, True)
    nodes += t(x + bw - 12, y + 18, color, lane, 8.5, False, "700", "end")

# fleches : 1->2->3->4 (droite), 4->5 (descend), 5->6->7->8 (gauche->droite rangee 2 inversee)
arrows = ""
for i in range(3):
    x, y = positions[i]
    arrows += arrow(x + bw, y + bh / 2, positions[i + 1][0], y + bh / 2)
# 4 -> 5 vertical
x4, y4 = positions[3]
x5, y5 = positions[4]
arrows += arrow(x4 + bw / 2, y4 + bh, x5 + bw / 2, y5)  # descend sous le 4 (meme colonne=3)
for i in range(4, 7):
    x, y = positions[i]
    nx = positions[i + 1][0]
    arrows += arrow(x, y + bh / 2, nx + bw, y + bh / 2) if nx < x else arrow(x + bw, y + bh / 2, nx, y + bh / 2)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "La boucle complete : de l'echec d'auth a l'alerte client", 22, False, "700")}
{t(40, 74, SUB, "Deux produits, une seule chaine : SENTINEL detecte et correle, Vigie priorise, repond et alerte. Cloisonnee par tenant a CHAQUE saut.", 12)}
{arrows}
{nodes}

{box(40, 420, 1100, 60, GREEN)}
{t(64, 445, INK, "Exactement-une-fois &amp; honnete de bout en bout", 13, False, "700")}
{t(64, 466, SUB, "Chaque saut cloisonne (RLS / topic par tenant) et idempotent (offset de bus, Idempotency-Key, une notif par motif). ~505 tests : API 359, portail 149, content 68, Scale 79, RLS 16.", 10.5)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "closed_loop.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
