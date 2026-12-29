#!/usr/bin/env python3
"""docs/screenshots/restore_inhibit.png : corrélation inhibition de restauration (T1490) --
suppression de clichés/sauvegardes, précurseur de rançongiciel, par correspondance de phrase."""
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


# Commandes : matchees (destructrices) vs ignorees (legitimes).
match = [
    "vssadmin.exe delete shadows /all /quiet",
    "wmic shadowcopy delete",
    "wbadmin delete catalog -quiet",
    "bcdedit /set {default} recoveryenabled no",
]
ignore = [
    "vssadmin list shadows",
    "wbadmin get status",
    "powershell Get-ComputerRestorePoint",
]
my = ""
for i, c in enumerate(match):
    y = 180 + i * 30
    my += t(64, y, GREEN, "\u2714", 12, False, "700")
    my += t(86, y, INK, c, 11, True)
ig = ""
for i, c in enumerate(ignore):
    y = 180 + i * 30
    ig += t(624, y, SUB, "\u2718", 12, False, "700")
    ig += t(646, y, SUB, c, 11, True)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Inhibition de la restauration (T1490) : le precurseur du rancongiciel", 22, False, "700")}
{t(40, 72, SUB, "Avant de chiffrer, l'attaquant supprime les cliches (Volume Shadow Copies) et sauvegardes pour empecher le retour arriere.", 12)}
{t(40, 92, SUB, "La preuve est la ligne de commande : on ne declenche que sur les phrases DESTRUCTRICES, jamais sur un inventaire legitime.", 12)}

{box(48, 150, 552, 170, GREEN)}
{t(64, 172, GREEN, "Declenche -&gt; T1490", 12, False, "700")}
{my}

{box(608, 150, 528, 170, "#24324a")}
{t(624, 172, SUB, "Ignore (legitime)", 12, False, "700")}
{ig}

{box(40, 342, 1096, 96, VIOLET)}
{t(64, 370, INK, "Renforce la reponse rancongiciel", 13.5, False, "700")}
{t(64, 396, SUB, "• Detection publiee avec rule_id 'ransomware' -&gt; cote Vigie, le playbook SOAR pb-ransomware s'enrole (isolement + 4-eyes).", 11)}
{t(64, 416, SUB, "• Anti-flood par (tenant, hote) : une seule detection par fenetre courte. Cloisonne par tenant. Correlation : 43 tests (dont 8 T1490).", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "restore_inhibit.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
