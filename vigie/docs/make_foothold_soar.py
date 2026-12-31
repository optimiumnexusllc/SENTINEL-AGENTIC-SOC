#!/usr/bin/env python3
"""docs/screenshots/foothold_soar.png : chaine prise de pied (TA0003) -> playbook SOAR dedie.
Ferme detection -> reponse. L'IA propose, le code verifie (gardes 4-eyes). v4.38.21."""
import os
import cairosvg

W, H = 1180, 480
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


actions = [
    ("inspect_persistence", "Inspecter la persistance", "auto", GREEN),
    ("disable_persistence", "Desactiver la persistance", "needs_approval", AMBER),
    ("isolate_host", "Isoler l'hote", "needs_approval", AMBER),
    ("open_ticket", "Ouvrir un ticket", "auto", GREEN),
    ("notify_csirt", "Notifier le CSIRT", "auto", GREEN),
]
rr = ""
y = 190
for kind, desc, decision, col in actions:
    rr += t(646, y, INK, kind, 11, True, "700")
    rr += t(820, y, SUB, desc, 10, True)
    rr += t(1000, y, col, decision, 10, True, "700")
    y += 29

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Detection -&gt; reponse : playbook SOAR \u00ab prise de pied \u00bb", 22, False, "700")}
{t(40, 72, SUB, "La chaine execution->persistance (rule_id=persistence) declenche un playbook dedie. L'IA propose, le CODE verifie : toute action a effet exige une approbation (4-eyes).", 11)}

{box(48, 106, 560, 252, VIOLET)}
{t(70, 132, VIOLET, "Detection correlee (entree)", 12.5, False, "700")}
{t(70, 160, INK, "tactic  : TA0003 (Persistance)", 11, True, "700")}
{t(70, 182, SUB, "mitre   : T1547 / T1053 / T1543", 10.8, True)}
{t(70, 204, SUB, "rule_id : persistence", 10.8, True)}
{t(70, 226, SUB, "ruleGroups = [persistence, T1547]", 10.8, True)}
{t(70, 254, INK, "trigger du playbook :", 11, True, "700")}
{t(70, 276, SUB, "kind=incident ET ruleGroups.includes(", 10.6, True)}
{t(70, 292, SUB, "   'persistence')", 10.6, True)}
{t(70, 320, SUB, "Hors groupe -&gt; playbook non attache.", 10.6, True)}

{box(624, 106, 512, 252, CYAN)}
{t(646, 132, CYAN, "pb-foothold (sortie)", 12.5, False, "700")}
{t(646, 162, SUB, "action", 10, True)}
{t(820, 162, SUB, "description", 10, True)}
{t(1000, 162, SUB, "decision", 10, True)}
{rr}
{t(646, 338, SUB, "needs_approval = effet (4-eyes) ; auto = sans effet.", 10.3, True)}

{box(48, 374, 1088, 54, GREEN)}
{t(72, 396, INK, "Garde deterministe \u00ab le code verifie \u00bb", 12.5, False, "700")}
{t(72, 416, SUB, "disable_persistence et isolate_host exigent un agent enrole (requireAgent) : sans cible, l'action est BLOQUEE, jamais executable.", 10.8)}

{box(48, 440, 1088, 30, CYAN)}
{t(72, 460, SUB, "Symetrique de pb-defense-evasion. Non-regression : 3 tests moteur. API : 396 tests (RLS 17 controles). v4.38.21.", 10.6)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "foothold_soar.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
