#!/usr/bin/env python3
"""docs/screenshots/forwarder.png : le pont d'execution bus -> Vigie — lit
detections.<tenant>, POST /ingest/detection, offsets exactement-une-fois."""
import os
import cairosvg

W, H = 1180, 470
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
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="2.4" marker-end="url(#a)"/>'


# table de decision du forwarder
rows = [
    ("2xx", "accepte -> offset avance", GREEN),
    ("404", "tenant inconnu -> saute (terminal)", AMBER),
    ("5xx / reseau", "transitoire -> BLOQUE, retente", RED),
]
tbl = ""
for i, (code, act, col) in enumerate(rows):
    y = 300 + i * 40
    tbl += box(620, y, 520, 32, col)
    tbl += t(640, y + 21, col, code, 11, True, "700")
    tbl += t(760, y + 21, SUB, act, 10.5)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Pont d'execution bus -> Vigie (forwarder)", 22, False, "700")}
{t(40, 74, SUB, "La glue qui fait VRAIMENT tourner la boucle : lit le bus, pousse sur l'API, exactement-une-fois. Deploye en unite systemd (timer).", 12)}

{box(40, 128, 250, 70, CYAN)}
{t(60, 156, VIOLET, "detections.&lt;tenant&gt;", 12, True, "700")}
{t(60, 178, SUB, "consommateur par tenant", 10)}
{arrow(290, 163, 380, 163)}

{box(380, 118, 300, 90, GREEN)}
{t(400, 144, GREEN, "sentinel_detection_forwarder", 11.5, True, "700")}
{t(400, 168, SUB, "Idempotency-Key = &lt;tenant&gt;:&lt;offset&gt;", 9.5, True)}
{t(400, 188, SUB, "jeton machine (role ingest, OpenBao)", 10)}
{arrow(680, 163, 770, 163)}

{box(770, 128, 370, 70, AMBER)}
{t(790, 156, AMBER, "POST /v1/ingest/detection", 12, True, "700")}
{t(790, 178, SUB, "-> incident + plan SOAR (portail)", 10)}

{t(620, 284, INK, "Avancee d'offset selon la reponse (exactement-une-fois)", 12, False, "700")}
{tbl}

{box(40, 240, 540, 190, VIOLET)}
{t(64, 268, INK, "Garanties", 14, False, "700")}
{t(64, 294, SUB, "• Cle d'idempotence deterministe par position de bus :", 11)}
{t(76, 312, SUB, "un rejeu (commit manque, redemarrage) -> MEME incident", 11)}
{t(76, 330, SUB, "cote Vigie (replayed=true), jamais de doublon.", 11)}
{t(64, 352, SUB, "• Reprise exacte : l'offset ne depasse jamais une", 11)}
{t(76, 370, SUB, "detection non livree. Rien n'est perdu.", 11)}
{t(64, 392, SUB, "• Cloisonnement : un consommateur par topic tenant.", 11)}
{t(64, 414, SUB, "• 7 tests : idempotence, blocage, saut 404, isolation.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "forwarder.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
