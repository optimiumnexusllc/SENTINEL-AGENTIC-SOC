#!/usr/bin/env python3
"""docs/screenshots/webhook_lifecycle.png : cycle de vie complet de la livraison
webhook — configurer, livrer, journaliser, backoff, superviser, rejouer, retenir."""
import os
import math
import cairosvg

W, H = 1180, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


stages = [
    ("Configurer", "PUT /webhook", "https + secret >= 16", CYAN),
    ("Livrer", "POST /dispatch", "signe HMAC, 2xx -> livre", GREEN),
    ("Journaliser", "webhook_delivery", "statut, duree, erreur (RLS)", VIOLET),
    ("Backoff", "next_attempt_at", "60s..6h, pas de matraquage", AMBER),
    ("Superviser", "/metrics + alerte", "pending_backoff, failures", CYAN),
    ("Rejouer", "POST .../retry", "re-arme apres reparation", GREEN),
    ("Retenir", "CronJob 90j", "purge_webhook_deliveries", RED),
]

cx, cy, r = 590, 310, 188
n = len(stages)
nodes = ""
# cercle de vie
for i, (name, api, detail, col) in enumerate(stages):
    ang = -math.pi / 2 + i * 2 * math.pi / n
    x = cx + r * math.cos(ang)
    y = cy + r * math.sin(ang)
    bw, bh = 178, 58
    nodes += (f'<rect x="{x - bw/2:.0f}" y="{y - bh/2:.0f}" width="{bw}" height="{bh}" rx="10" '
              f'fill="{PANEL}" stroke="{col}"/>')
    nodes += t(x, y - 8, INK, f"{i+1}. {name}", 12.5, False, "700", "middle")
    nodes += t(x, y + 8, SUB, api, 9.5, True, "400", "middle")
    nodes += t(x, y + 22, SUB, detail, 8.5, False, "400", "middle")

# fleches entre etapes (arc)
arcs = ""
for i in range(n):
    a0 = -math.pi / 2 + i * 2 * math.pi / n
    a1 = -math.pi / 2 + (i + 1) * 2 * math.pi / n
    ra = r - 46
    x0, y0 = cx + ra * math.cos(a0 + 0.26), cy + ra * math.sin(a0 + 0.26)
    x1, y1 = cx + ra * math.cos(a1 - 0.26), cy + ra * math.sin(a1 - 0.26)
    arcs += (f'<path d="M {x0:.0f} {y0:.0f} A {ra} {ra} 0 0 1 {x1:.0f} {y1:.0f}" '
             f'fill="none" stroke="{CYAN}" stroke-width="2" marker-end="url(#a)" opacity="0.8"/>')

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Livraison webhook : cycle de vie complet", 22, False, "700")}
{t(40, 74, SUB, "De la configuration à la rétention — tracé, résilient, supervisé, auto-réparable et borné. Chaque étape cloisonnée par tenant (RLS).", 12)}
{arcs}
{nodes}
{t(cx, cy - 6, GREEN, "boucle managée", 13, False, "700", "middle")}
{t(cx, cy + 14, SUB, "exactement-une-fois", 10, True, "400", "middle")}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "webhook_lifecycle.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
