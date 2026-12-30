#!/usr/bin/env python3
"""docs/screenshots/bas_coverage.png : les angles morts BAS T1098/T1136/T1531 sont combles --
des regles SENTINEL niveau 8 sur useradd/groupadd/userdel font passer la validation a 10/10."""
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


rows = [
    ("T1098-user-add", "useradd", "100910", "T1136"),
    ("T1136-group-add", "groupadd", "100911", "T1136"),
    ("T1531-account-removed", "userdel", "100912", "T1531"),
]
rr = ""
y = 258
for sonde, prog, rid, mitre in rows:
    rr += t(70, y, INK, sonde, 11, True)
    rr += t(320, y, SUB, prog, 11, True)
    rr += t(470, y, GREEN, "\u2714 detectee", 11, True, "700")
    rr += t(620, y, SUB, f"regle {rid} (niv. 8)", 10.5, True)
    rr += t(900, y, VIOLET, mitre, 11, True, "700")
    y += 34

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Combler les angles morts BAS : 7/10 -&gt; 10/10", 22, False, "700")}
{t(40, 72, SUB, "La console Pentest/BAS signalait 3 angles morts : useradd / groupadd / userdel non detectes (persistance + impact).", 12)}
{t(40, 92, SUB, "La validation ne retient une sonde que si une alerte de niveau &gt;= 8 porte son marqueur. Faute de regle, ces 3 restaient muettes.", 12)}

{box(40, 118, 1100, 70, AMBER)}
{t(64, 146, INK, "Le correctif", 13.5, False, "700")}
{t(64, 172, SUB, "3 regles SENTINEL (niveau 8) sur les evenements de cycle de vie des comptes locaux, dans le fichier de regles deja charge.", 11)}

{box(40, 210, 1100, 150, GREEN)}
{t(64, 236, GREEN, "Sondes desormais detectees", 12.5, False, "700")}
{rr}

{box(40, 384, 1100, 70, VIOLET)}
{t(64, 412, INK, "Honnete &amp; verrouille", 13.5, False, "700")}
{t(64, 438, SUB, "Test tests/test_account_rules.sh : lie chaque regle a la ligne injectee par sa sonde (le motif doit correspondre) + XML. v4.38.14.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "bas_coverage.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
