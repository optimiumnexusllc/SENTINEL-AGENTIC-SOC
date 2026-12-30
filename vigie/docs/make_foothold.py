#!/usr/bin/env python3
"""docs/screenshots/foothold.png : nouvelle chaine XDR execution -> persistance (TA0002 -> TA0003).
Prise de pied durable ; une persistance seule reste silencieuse. v4.38.20."""
import os
import cairosvg

W, H = 1180, 460
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


def arrow(x1, y, x2, col):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-10}" y2="{y}" stroke="{col}" stroke-width="2"/>'
            f'<path d="M{x2-10},{y-5} L{x2},{y} L{x2-10},{y+5} Z" fill="{col}"/>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Nouvelle chaine XDR : prise de pied (execution puis persistance)", 21, False, "700")}
{t(40, 72, SUB, "Une execution suspecte suivie, sur le MEME hote, de l'etablissement d'une persistance = foothold durable. On ne derive la chaine que si les deux maillons sont presents.", 11)}

{box(60, 118, 330, 118, CYAN)}
{t(82, 144, CYAN, "Maillon 1 : EXECUTION", 12, False, "700")}
{t(82, 170, INK, "T1059 / TA0002", 11.5, True, "700")}
{t(82, 192, SUB, "powershell -enc ... | bash -c ...", 10.3, True)}
{t(82, 214, SUB, "reconnu par MITRE ou commande", 10, True)}

{arrow(400, 177, 470, GOLD if False else AMBER)}
{t(405, 168, SUB, "meme hote", 9.5)}
{t(405, 206, SUB, "fenetre 1800s", 9.5)}

{box(480, 118, 330, 118, VIOLET)}
{t(502, 144, VIOLET, "Maillon 2 : PERSISTANCE", 12, False, "700")}
{t(502, 170, INK, "T1547 / T1053 / T1543 - TA0003", 11, True, "700")}
{t(502, 192, SUB, "schtasks /create, crontab,", 10.3, True)}
{t(502, 210, SUB, "systemctl enable, reg add, sc create", 10, True)}

{arrow(820, 177, 890, GREEN)}

{box(900, 118, 220, 118, GREEN)}
{t(922, 144, GREEN, "Detection", 12, False, "700")}
{t(922, 170, INK, "TA0003", 12, True, "700")}
{t(922, 192, SUB, "prise de pied", 10.3, True)}
{t(922, 210, SUB, "cloisonnee/tenant", 10, True)}

{box(60, 256, 1060, 92, AMBER)}
{t(84, 282, INK, "Honnete \u00ab requiert les deux maillons \u00bb", 12.5, False, "700")}
{t(84, 308, SUB, "• Une PERSISTANCE seule (tache planifiee, service) sans execution recente reste SILENCIEUSE : elle peut relever d'une administration legitime.", 10.8)}
{t(84, 328, SUB, "• Une EXECUTION seule ne declenche pas non plus. Seul l'enchainement execution -> persistance, meme hote, dans la fenetre, fait foi.", 10.8)}

{box(60, 362, 1060, 76, CYAN)}
{t(84, 388, INK, "Bout en bout", 12.5, False, "700")}
{t(84, 412, SUB, "T1547/T1543 mappent TA0003 dans la couverture ATT&amp;CK du portail. 8e chaine du moteur. Non-regression : 9 tests (8 unitaires + 1 bout-en-bus). Scale : 148 tests. v4.38.20.", 10.6)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "foothold.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
