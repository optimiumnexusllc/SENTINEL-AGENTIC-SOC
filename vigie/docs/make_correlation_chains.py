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


rr = ""
y = 180
for c in chains:
    crit = c["severity"] == "critical"
    rr += f'<rect x="60" y="{y-18}" width="1060" height="26" rx="5" fill="#0b1220" stroke="{"#F87171" if crit else "#24324a"}" stroke-width="1"/>'
    rr += f'<rect x="60" y="{y-18}" width="4" height="26" fill="{"#F87171" if crit else "#24324a"}"/>'
    rr += t(78, y, SUB, c["tactic_label"], 10, False)
    rr += t(330, y, INK, c["label"], 11, False, "600")
    rr += t(900, y, CYAN, c["technique"], 10.5, True, "700")
    rr += t(1010, y, RED if crit else SUB, "Critique" if crit else "Elevee", 10, False, "700")
    y += 34

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail : chaines de correlation XDR couvertes", 22, False, "700")}
{t(40, 72, SUB, "Inventaire de capacite : ce que le moteur SAIT detecter, ordonne selon la kill-chain. Source = export du moteur Scale (zero derive, controle en CI).", 11)}

{box(48, 100, 1088, 56, CYAN)}
{t(70, 126, CYAN, f"Chaines de correlation XDR — {data['count']} couvertes", 15, False, "700")}
{t(70, 146, SUB, "etape kill-chain · motif · technique MITRE · criticite (le sens passe par le texte, WCAG)", 10.3)}

{rr}

{box(48, 468, 1088, 72, VIOLET)}
{t(72, 494, INK, "Source de verite unique", 12.5, False, "700")}
{t(72, 516, SUB, "correlation-chains.json est exporte de scale/sentinel_correlate.py ; un test verifie la synchro catalogue<->constantes<->bus, et la CI rejette toute derive.", 10.6)}
{t(72, 534, SUB, "Non-regression : 5 tests Scale (catalogue) + 6 tests portail (lib + panneau). Scale 153, portail 196. v4.38.23.", 10.6)}
</svg>'''

out = os.path.join(HERE, "screenshots", "correlation_chains.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
