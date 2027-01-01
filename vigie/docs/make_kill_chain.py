#!/usr/bin/env python3
"""docs/screenshots/kill_chain.png : le moteur Scale mesure la LARGEUR d'une attaque
(tactiques distinctes sur un meme hote) en complement de la DUREE. v4.38.62."""
import os
import cairosvg

W, H = 1180, 470
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, AMBER, RED, GREEN = "#22D3EE", "#F59E0B", "#F87171", "#22C55E"
MONO = "DejaVu Sans Mono,monospace"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>')


# kill-chain stages for host srv1
stages = [
    ("TA0001", "Acces initial", "T1078", GREEN),
    ("TA0004", "Elevation de privileges", "T1068", AMBER),
    ("TA0008", "Mouvement lateral", "T1021", RED),
]
x = 70
chain = ""
for i, (ta, name, tech, col) in enumerate(stages):
    chain += box(x, 180, 300, 78, col)
    chain += t(x + 18, 208, col, ta, 13, True, "700")
    chain += t(x + 18, 230, INK, name, 12)
    chain += t(x + 18, 250, SUB, tech, 11, True)
    if i < len(stages) - 1:
        ax = x + 300
        chain += f'<line x1="{ax+6}" y1="219" x2="{ax+30}" y2="219" stroke="{SUB}" stroke-width="2"/>'
        chain += f'<polygon points="{ax+30},219 {ax+22},215 {ax+22},223" fill="{SUB}"/>'
    x += 336

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Scale : progression kill-chain (largeur de l'attaque)", 21, False, "700")}
{t(40, 72, SUB, "chain_persistence mesure la DUREE d'une chaine ; kill_chain_progression mesure la LARGEUR : combien de TACTIQUES distinctes frappent un meme hote.", 10.6)}
{t(40, 90, SUB, "Un hote qui cumule plusieurs tactiques (acces -> elevation -> lateralisation...) est une campagne MULTI-ETAPES en cours, au-dela d'une seule chaine.", 10.6)}

{box(40, 150, 1100, 130, CYAN)}
{t(62, 174, CYAN, "Hote srv1 (tenant corp) -- 3 tactiques distinctes", 12.5, False, "700")}
{chain}

{box(40, 300, 540, 70, AMBER)}
{t(62, 326, AMBER, "stage_count = 3  ->  multi_stage = true", 12.5, True, "700")}
{t(62, 350, SUB, "Seuil min_stages = 3. Deux tactiques seulement -> non signale.", 10.5)}

{box(600, 300, 540, 70, CYAN)}
{t(622, 326, CYAN, "Cloisonne par (tenant, hote)", 12.5, False, "700")}
{t(622, 350, SUB, "Meme nom d'hote dans deux tenants -> jamais fusionne. Deterministe, sans re-correler.", 10.5)}

{box(40, 384, 1100, 62, GREEN)}
{t(62, 410, GREEN, "Largeur + duree = deux lectures complementaires d'une meme campagne", 12, False, "700")}
{t(62, 430, SUB, "Une tactique repetee ne compte qu'une etape ; les techniques sont listees. Scale : 165 tests. v4.38.62.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "kill_chain.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
