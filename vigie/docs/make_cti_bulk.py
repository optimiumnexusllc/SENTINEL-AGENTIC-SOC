#!/usr/bin/env python3
"""docs/screenshots/cti-bulk.png : upsert CTI en lot — atomique, idempotent,
tout-ou-rien. Rafraîchissement de flux (KEV, abuse.ch) en une requête."""
import os
import cairosvg

W, H = 1180, 540
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"
MONO = "DejaVu Sans Mono,monospace"


def panel(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Upsert CTI en lot — rafraîchir un flux en une requête, atomique et idempotent", 20, False, "700")}
{t(40, 72, CYAN, "POST /cti/bulk (rôle cti) — valide tout le lot AVANT d'écrire : tout ou rien", 13)}

{panel(40, 96, 545, 250, "#24324d")}
{t(64, 124, INK, "Requête — lot valide", 13, False, "700")}
{t(64, 152, SUB, "POST /v1/cti/bulk", 12, True)}
{t(64, 178, SUB, "{ \"signals\": [", 12, True)}
{t(84, 200, INK, "{ \"cve\": \"CVE-2026-1337\", \"kev\": true,", 11, True)}
{t(104, 218, INK, "\"epss\": 0.942 },", 11, True)}
{t(84, 240, INK, "{ \"cve\": \"CVE-2026-0001\", \"exploited\": true }", 11, True)}
{t(64, 262, SUB, "] }", 12, True)}
{t(64, 300, GREEN, "200  { \"upserted\": 2 }", 13, True, "700")}
{t(64, 326, SUB, "une seule instruction INSERT .. ON CONFLICT", 11)}

{panel(605, 96, 535, 250, AMBER)}
{t(629, 124, INK, "Requête — un élément invalide", 13, False, "700")}
{t(629, 152, SUB, "{ \"signals\": [", 12, True)}
{t(649, 174, INK, "{ \"cve\": \"CVE-2026-1337\" },", 11, True)}
{t(649, 196, RED, "{ \"kev\": true }", 11, True, "700")}{t(760, 196, SUB, "(cve manquante)", 11, True)}
{t(629, 218, SUB, "] }", 12, True)}
{t(629, 256, RED, "400  element 1 : champ 'cve' requis", 12, True, "700")}
{t(629, 288, AMBER, "RIEN n'est ecrit", 13, True, "700")}
{t(629, 312, SUB, "le 1er element valide n'est PAS applique :", 11)}
{t(629, 330, SUB, "pas d'application partielle (CLAUDE.md §4/§5)", 11)}

{panel(40, 366, 1100, 140, CYAN)}
{t(64, 396, INK, "Garanties", 14, False, "700")}
{t(64, 426, GREEN, "✔ Atomique", 12, False, "700")}{t(200, 426, SUB, "une instruction = tout ou rien ; aucune ligne orpheline en cas d'erreur", 12)}
{t(64, 450, GREEN, "✔ Idempotent", 12, False, "700")}{t(200, 450, SUB, "ON CONFLICT (cve) met à jour ; rejouer le même lot ne change rien", 12)}
{t(64, 474, GREEN, "✔ Déterministe", 12, False, "700")}{t(200, 474, SUB, "CVE en double rejetée, EPSS borné [0,1], lot ≤ 1000 — validé en amont (module pur)", 12)}
{t(64, 498, GREEN, "✔ Privilégié", 12, False, "700")}{t(200, 498, SUB, "rôle 'cti' requis ; signal global, aucune donnée tenant", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "cti-bulk.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
