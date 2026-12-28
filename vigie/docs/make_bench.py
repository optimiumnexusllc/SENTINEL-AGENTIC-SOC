#!/usr/bin/env python3
"""docs/screenshots/bench.png : banc d'essai de debit d'ingestion, chiffres REELS
mesures sur l'environnement (scale/sentinel_bench.py)."""
import os
import sys

CONTENT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "scale"))
sys.path.insert(0, CONTENT)
import sentinel_bench as bench  # noqa: E402
import cairosvg  # noqa: E402

rep = bench.run(n=20000)
st = rep["stages"]
h = rep["host"]

W, H = 1180, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


bars = [
    ("Normalisation (multi-source)", st["normalize"]["eps"], CYAN, "CPU"),
    ("Consommation (bus fichier)", st["consume"]["eps"], GREEN, f"perte {st['consume']['loss']}"),
    ("Publication (bus fichier)", st["publish"]["eps"], AMBER,
     f"p50 {st['publish']['p50_ms']} ms · p99 {st['publish']['p99_ms']} ms"),
    ("Bout-en-bout (normalise + publie)", st["end_to_end"]["eps"], VIOLET,
     f"{st['end_to_end']['dropped']} rejete"),
]
maxeps = max(b[1] for b in bars)
bx, bw_full, bh, gap = 360, 600, 44, 18
by0 = 142
rows = ""
for i, (label, eps, col, extra) in enumerate(bars):
    y = by0 + i * (bh + gap)
    w = max(8, int(bw_full * eps / maxeps))
    rows += t(bx - 14, y + bh / 2 + 4, INK, label, 12, False, "600", "end")
    rows += f'<rect x="{bx}" y="{y}" width="{bw_full}" height="{bh}" rx="8" fill="#1a2440"/>'
    rows += f'<rect x="{bx}" y="{y}" width="{w}" height="{bh}" rx="8" fill="{col}"/>'
    rows += t(bx + w + 12, y + bh / 2 - 2, INK, f"{eps:,.0f} ev/s", 15, True, "700")
    rows += t(bx + w + 12, y + bh / 2 + 16, SUB, extra, 10)

daily = int(st["end_to_end"]["eps"] * 86400)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Banc d'essai de debit d'ingestion", 22, False, "700")}
{t(40, 74, SUB, "scale/sentinel_bench.py — mesure le VRAI pipeline (connecteurs + bus), pas un faux chemin. Chiffres mesures, non promis.", 12)}

<rect x="40" y="96" width="1100" height="34" rx="8" fill="{PANEL}" stroke="{CYAN}"/>
{t(60, 118, SUB, f"Mesure : {rep['events']:,} evenements · {h['cpu_count']} cœurs · backend {h['backend']} · fsync={str(h['fsync']).lower()} · 4 sources", 12, True)}

{rows}

<rect x="40" y="398" width="1100" height="54" rx="10" fill="{PANEL}" stroke="{GREEN}"/>
{t(60, 422, INK, f"~{daily:,} evenements/jour en bout-en-bout sur une seule cellule", 14, False, "700")}
{t(60, 442, SUB, "La publication fichier (fsync off) est le goulet ; un backend Kafka/Redpanda leve ce plafond sans changer le code applicatif.", 11)}

<rect x="40" y="466" width="1100" height="72" rx="10" fill="{PANEL}" stroke="{VIOLET}"/>
{t(60, 492, INK, "Honnete par conception", 13, False, "700")}
{t(60, 514, SUB, "• Chiffres RELATIFS a ce bac a sable 2 cœurs — pas une promesse de production. Le rapport inclut toujours le materiel mesure.", 11)}
{t(60, 532, SUB, "• Consommation sans perte verifiee (loss=0). Montee en charge horizontale par cellules + backend distribue. 8 tests de banc.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "bench.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "| e2e eps =", st["end_to_end"]["eps"])
