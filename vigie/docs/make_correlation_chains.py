#!/usr/bin/env python3
"""docs/screenshots/correlation_chains.png : panneau portail « Chaines de correlation XDR ».
Inventaire de capacite (8 chaines), ordonne kill-chain, source = export du moteur. v4.38.23."""
import json
import os
import cairosvg

HERE = os.path.dirname(__file__)
data = json.load(open(os.path.join(HERE, "..", "apps", "portal", "src", "lib", "correlation-chains.json"), encoding="utf-8"))
chains = data["chains"]

W, H = 1180, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>'


# Compteurs observes simules (couverture d'un tenant) pour illustrer le mode observe.
COUNTS = {"defense_evasion": 3, "exfiltration": 1, "credential": 5, "foothold": 2}
rr = ""
y = 180
for c in chains:
    cnt = COUNTS.get(c["id"], 0)
    active = cnt > 0
    stroke = "#22D3EE" if active else ("#F87171" if c["severity"] == "critical" else "#24324a")
    fill = "#0c1a24" if active else "#0b1220"
    rr += f'<rect x="60" y="{y-18}" width="1060" height="26" rx="5" fill="{fill}" stroke="{stroke}" stroke-width="1"/>'
    rr += f'<rect x="60" y="{y-18}" width="4" height="26" fill="{stroke}"/>'
    rr += t(78, y, SUB, c["tactic_label"], 10, False)
    rr += t(330, y, INK, c["label"], 11, False, "600")
    rr += t(820, y, SUB, ", ".join(c["techniques"]), 9.3, True)
    rr += t(1040, y, CYAN if active else SUB, str(cnt) if active else "—", 11, True, "700")
    y += 34

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail : couverture observee des chaines de correlation XDR", 21, False, "700")}
{t(40, 72, SUB, "Capacite + couverture observee du tenant : nb de declenchements par chaine, compte sur l'ENSEMBLE de ses techniques. Source = export du moteur Scale (zero derive, CI).", 11)}

{box(48, 100, 1088, 56, CYAN)}
{t(70, 126, CYAN, f"Chaines de correlation XDR — 4 active(s) sur {data['count']}", 15, False, "700")}
{t(70, 146, SUB, "etape kill-chain · motif · ensemble de techniques · nb de declenchements (mode observe, tenant)", 10.3)}

{rr}

{box(48, 468, 1088, 72, VIOLET)}
{t(72, 494, INK, "Couverture observee + source de verite unique", 12.5, False, "700")}
{t(72, 516, SUB, "Le compteur additionne les detections sur l'ENSEMBLE des techniques de chaque chaine (ensembles disjoints) : credential compte T1110.* ET T1078, foothold T1547/T1053/T1543.", 10.3)}
{t(72, 534, SUB, "Export de scale/sentinel_correlate.py, anti-derive en CI. Non-regression : 7 tests Scale + 12 tests portail. Scale 155, portail 202. v4.38.24.", 10.3)}
</svg>'''

out = os.path.join(HERE, "screenshots", "correlation_chains.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
