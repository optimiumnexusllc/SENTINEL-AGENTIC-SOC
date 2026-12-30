#!/usr/bin/env python3
"""docs/screenshots/defense_evasion_soar.png : detection T1562 -> playbook SOAR dedie.
Ferme detection -> reponse. L'IA propose, le code verifie (gardes 4-eyes). v4.38.19."""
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


# (action, risque, decision, couleur)
actions = [
    ("isolate_host", "Isoler l'hote", "needs_approval", AMBER),
    ("rearm_defenses", "Re-armer EDR/audit", "needs_approval", AMBER),
    ("open_ticket", "Ouvrir un ticket", "auto", GREEN),
    ("notify_csirt", "Notifier le CSIRT", "auto", GREEN),
]
rr = ""
y = 196
for kind, desc, decision, col in actions:
    rr += t(646, y, INK, kind, 11, True, "700")
    rr += t(806, y, SUB, desc, 10, True)
    rr += t(985, y, col, decision, 10, True, "700")
    y += 30

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Detection -&gt; reponse : playbook SOAR \u00ab defenses alterees \u00bb", 22, False, "700")}
{t(40, 72, SUB, "La detection T1562 (rule_id=defense_evasion) declenche un playbook dedie. L'IA propose, le CODE verifie : toute action a effet exige une approbation (4-eyes).", 11.2)}

{box(48, 108, 560, 250, VIOLET)}
{t(70, 134, VIOLET, "Detection correlee (entree)", 12.5, False, "700")}
{t(70, 162, INK, "mitre   : T1562   tactic : TA0005", 11, True, "700")}
{t(70, 184, SUB, "rule_id : defense_evasion", 10.8, True)}
{t(70, 206, SUB, "ruleGroups = [defense_evasion, T1562]", 10.8, True)}
{t(70, 234, INK, "trigger du playbook :", 11, True, "700")}
{t(70, 256, SUB, "kind=incident ET ruleGroups.includes(", 10.6, True)}
{t(70, 272, SUB, "   'defense_evasion')", 10.6, True)}
{t(70, 300, SUB, "Sans ce groupe -&gt; playbook non attache", 10.6, True)}
{t(70, 322, SUB, "(aucune reponse hors perimetre).", 10.6, True)}

{box(624, 108, 512, 250, CYAN)}
{t(646, 134, CYAN, "pb-defense-evasion (sortie)", 12.5, False, "700")}
{t(646, 160, SUB, "action", 10, True)}
{t(806, 160, SUB, "description", 10, True)}
{t(985, 160, SUB, "decision", 10, True)}
{rr}
{t(646, 326, SUB, "needs_approval = effet (4-eyes) ; auto = sans effet.", 10.3, True)}
{t(646, 344, RED, "sans agent enrole -&gt; isolate/rearm BLOQUES", 10.3, True, "700")}

{box(48, 374, 1088, 54, GREEN)}
{t(72, 396, INK, "Garde deterministe \u00ab le code verifie \u00bb", 12.5, False, "700")}
{t(72, 416, SUB, "isolate_host et rearm_defenses exigent un agent enrole (requireAgent) : sans cible, l'action est BLOQUEE, jamais executable. Rien a effet sans controle amont.", 10.8)}

{box(48, 440, 1088, 30, CYAN)}
{t(72, 460, SUB, "Non-regression : 3 tests moteur + boucle complete. API : 393 tests (RLS 17 controles). v4.38.19.", 10.6)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "defense_evasion_soar.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
