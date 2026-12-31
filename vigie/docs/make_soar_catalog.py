#!/usr/bin/env python3
"""docs/screenshots/soar_catalog.png : catalogue SOAR complet (8 playbooks) reliant chaque
chaine de detection a sa reponse. Couverture detection -> reponse. v4.38.22."""
import os
import cairosvg

W, H = 1180, 600
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


# (playbook, declencheur, actions a effet (4-eyes))
rows = [
    ("pb-ransomware", "ruleGroups: ransomware | S1", "isolate_host, disable_account"),
    ("pb-defense-evasion", "ruleGroups: defense_evasion", "isolate_host, rearm_defenses"),
    ("pb-foothold", "ruleGroups: persistence", "disable_persistence, isolate_host"),
    ("pb-exfiltration", "ruleGroups: T1041", "block_egress, isolate_host"),
    ("pb-lateral-movement", "ruleGroups: T1021", "disable_account, isolate_host, force_reauth"),
    ("pb-privilege-escalation", "ruleGroups: T1068/T1548", "disable_account, revoke_privileges"),
    ("pb-data-breach", "personalData = vrai", "(RGPD: ticket, DPO, minuteur)"),
    ("pb-critical-vuln", "vulnerabilite bande P1", "escalate"),
]
rr = ""
y = 196
for pb, trig, acts in rows:
    rr += t(70, y, CYAN, pb, 10.5, True, "700")
    rr += t(330, y, SUB, trig, 10, True)
    rr += t(650, y, INK, acts, 9.6, True)
    y += 31

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Catalogue SOAR : 8 playbooks, detection -&gt; reponse", 22, False, "700")}
{t(40, 72, SUB, "Chaque chaine de detection a desormais sa reponse orchestree. L'IA propose, le CODE verifie : toute action a effet est soumise a approbation (4-eyes) et a une garde.", 11)}

{box(48, 108, 1088, 340, CYAN)}
{t(70, 134, CYAN, "playbook", 10.5, True, "700")}
{t(330, 134, SUB, "declencheur (ruleGroups / contexte)", 10.5, True, "700")}
{t(650, 134, INK, "actions a effet (approbation 4-eyes)", 10.5, True, "700")}
<line x1="64" y1="146" x2="1120" y2="146" stroke="#24324a" stroke-width="1"/>
{rr}

{box(48, 464, 540, 120, GREEN)}
{t(70, 490, GREEN, "Couverture detection -&gt; reponse", 12, False, "700")}
{t(70, 516, SUB, "• 6 chaines de correlation sur 8 ont une reponse", 10.5, True)}
{t(70, 534, SUB, "  dediee ; ransomware couvre aussi T1490.", 10.5, True)}
{t(70, 556, SUB, "• Actions sans effet (ticket, notify) -&gt; auto.", 10.5, True)}
{t(70, 574, SUB, "• Actions a effet -&gt; 4-eyes + garde (agent/gravite).", 10.5, True)}

{box(604, 464, 532, 120, VIOLET)}
{t(626, 490, VIOLET, "Gardes deterministes", 12, False, "700")}
{t(626, 516, SUB, "requireAgent : pas d'agent enrole -&gt; action BLOQUEE", 10.3, True)}
{t(626, 534, SUB, "requireSevere : constat non grave -&gt; action BLOQUEE", 10.3, True)}
{t(626, 560, SUB, "Non-regression : 16 tests moteur. API : 401 tests.", 10.3, True)}
{t(626, 578, SUB, "v4.38.22.", 10.3, True)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "soar_catalog.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
