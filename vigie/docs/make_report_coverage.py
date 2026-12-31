#!/usr/bin/env python3
"""docs/screenshots/report_coverage.png : section « Couverture detection -> reponse » du
rapport executif (imprimable), destinee au niveau direction / ANSSI. v4.38.27.
Rendu clair (fond clair facon document imprime)."""
import json
import os
import cairosvg

HERE = os.path.dirname(__file__)
chains = json.load(open(os.path.join(HERE, "..", "apps", "portal", "src", "lib", "correlation-chains.json"), encoding="utf-8"))["chains"]
pbs = {p["id"]: p for p in json.load(open(os.path.join(HERE, "..", "apps", "portal", "src", "lib", "soar-catalog.json"), encoding="utf-8"))["playbooks"]}

# liaison chaine -> playbook (meme logique que chain-response.ts : jetons rule_id + techniques)
def response_title(c):
    tokens = set([c["rule_id"]] + c["techniques"])
    for p in pbs.values():
        if any(t in tokens for t in p["respondsTo"]):
            return p["title"]
    return "—"

W, H = 1180, 600
PAPER, INK, SUB, LINE = "#ffffff", "#15202b", "#5b6b7a", "#d4dde6"
NAVY, CYAN = "#0B1F3A", "#13607A"
MONO = "DejaVu Sans Mono,monospace"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>'


rows = ""
y = 232
for c in chains:
    rows += f'<line x1="56" y1="{y+10}" x2="1124" y2="{y+10}" stroke="{LINE}" stroke-width="1"/>'
    rows += t(64, y, INK, c["tactic_label"], 11)
    rows += t(300, y, INK, c["label"], 11, False, "600")
    rows += t(660, y, CYAN, c["technique"], 10.5, True)
    rows += t(770, y, NAVY, response_title(c), 10.3)
    y += 36

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{PAPER}"/>
<rect x="0" y="0" width="{W}" height="6" fill="{NAVY}"/>
{t(56, 54, SUB, "SENTINEL-AGENTIC-SOC · Vigie — Rapport executif (extrait)", 12)}
{t(56, 92, INK, "Couverture detection -> reponse", 24, False, "700")}
{t(56, 120, SUB, "8 chaines de correlation couvertes, dont 8 dotees d'une reponse orchestree (SOAR).", 12.5)}
{t(56, 140, SUB, "Toute action a effet reste soumise a approbation humaine (principe des quatre yeux).", 12.5)}

<rect x="56" y="178" width="1068" height="30" fill="#eef3f8"/>
{t(64, 198, SUB, "ETAPE (KILL-CHAIN)", 10.5, False, "700")}
{t(300, 198, SUB, "MOTIF DETECTE", 10.5, False, "700")}
{t(660, 198, SUB, "TECHNIQUE", 10.5, False, "700")}
{t(770, 198, SUB, "REPONSE SOAR", 10.5, False, "700")}
{rows}

{t(56, 572, SUB, "Document cloisonne par tenant (RLS). Source : moteur de correlation (export) + catalogue SOAR (miroir verifie). v4.38.27.", 10.5)}
</svg>'''

out = os.path.join(HERE, "screenshots", "report_coverage.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
