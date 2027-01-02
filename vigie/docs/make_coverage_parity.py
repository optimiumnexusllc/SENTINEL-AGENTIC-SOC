#!/usr/bin/env python3
"""docs/screenshots/coverage_parity.png : contrat de parite console <-> portail. La couverture
observee a DEUX implementations (coverage() Python, buildChainCoverage() TS). Une golden fixture
partagee les verrouille sur les MEMES compteurs -- toute divergence casse un test."""
import os
import cairosvg

W, H = 1200, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}" text-anchor="{anchor}">{s}</text>'


# vecteur de compteurs identique des deux cotes (extrait de la golden fixture)
rows = [
    ("credential", "3", "1", "2", GREEN),
    ("discovery", "3", "1", "2", GREEN),
    ("defense_evasion", "1", "0", "0", AMBER),
    ("exfiltration", "1", "0", "0", AMBER),
    ("foothold", "1", "1", "1", GREEN),
    ("ransomware", "1", "0", "0", AMBER),
]
tbl = ""
y = 328
tbl += t(615, y, SUB, "chaine", 10.5, True, "700", "start")
tbl += t(900, y, SUB, "total", 10.5, True, "700", "middle")
tbl += t(975, y, SUB, "7j", 10.5, True, "700", "middle")
tbl += t(1045, y, SUB, "30j", 10.5, True, "700", "middle")
y += 22
for name, tot, w7, w30, col in rows:
    tbl += t(615, y, INK, name, 11, True)
    tbl += t(900, y, col, tot, 11, True, "700", "middle")
    tbl += t(975, y, SUB, w7, 11, True, "400", "middle")
    tbl += t(1045, y, SUB, w30, 11, True, "400", "middle")
    y += 21

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Contrat de parite : la couverture observee dit la MEME chose en console et au portail", 21, False, "700")}
{t(40, 72, SUB, "Deux implementations independantes de la meme regle. Une golden fixture partagee les verrouille sur un vecteur de compteurs identique.", 11.5)}

<!-- fixture -->
{box(48, 110, 300, 150, VIOLET)}
{t(68, 136, VIOLET, "Golden fixture (partagee)", 12.5, False, "700")}
{t(68, 160, SUB, "scale/tests/fixtures/", 10.5, True)}
{t(68, 176, SUB, "coverage-parity.json", 10.5, True)}
{t(68, 202, INK, "12 detections neutres", 11, True)}
{t(68, 220, SUB, "(mitre + ts_ms) + now_ms fige", 10.3, True)}
{t(68, 242, INK, "+ compteurs attendus", 11, True)}

<!-- arrows -->
{t(360, 150, SUB, "&#8594;", 22, False, "700")}
{t(360, 225, SUB, "&#8594;", 22, False, "700")}

<!-- python -->
{box(392, 110, 300, 64, GREEN)}
{t(412, 136, GREEN, "coverage()  — Python", 12, False, "700")}
{t(412, 158, SUB, "console  sentinel-scale chains --detections", 10, True)}

<!-- ts -->
{box(392, 196, 300, 64, CYAN)}
{t(412, 222, CYAN, "buildChainCoverage()  — TypeScript", 12, False, "700")}
{t(412, 244, SUB, "portail  CorrelationChainsPanel", 10, True)}

<!-- converge -->
{t(706, 150, SUB, "&#8594;", 22, False, "700")}
{t(706, 225, SUB, "&#8594;", 22, False, "700")}
{box(740, 110, 412, 150, GREEN)}
{t(760, 136, GREEN, "Meme vecteur de compteurs", 12.5, False, "700")}
{t(760, 160, INK, "count / count7d / count30d / active", 10.5, True)}
{t(760, 184, SUB, "identique des deux cotes, sinon un test casse", 10.3, True)}
{t(760, 214, VIOLET, "expect(got).toEqual(expected)  (TS)", 10.3, True, "700")}
{t(760, 232, VIOLET, "assertEqual(got, expected)     (Python)", 10.3, True, "700")}

<!-- table -->
{box(595, 300, 560, 192, CYAN)}
{t(615, 320, CYAN, "Extrait du vecteur (golden)", 11.5, False, "700")}
{tbl}

<!-- branches panel -->
{box(48, 300, 523, 192, AMBER)}
{t(68, 322, AMBER, "Branches exercees par la fixture", 12, False, "700")}
{t(68, 348, INK, "repli sous-technique", 11, True)}
{t(300, 348, SUB, "T1110.001 -&gt; T1110 (credential)", 10, True)}
{t(68, 372, INK, "a cheval 7j / 30j", 11, True)}
{t(300, 372, SUB, "detection a 20j : 30j oui, 7j non", 10, True)}
{t(68, 396, INK, "sans horodatage", 11, True)}
{t(300, 396, SUB, "total seul, aucune fenetre (honnetete)", 10, True)}
{t(68, 420, INK, "futur (horloge decalee)", 11, True)}
{t(300, 420, SUB, "n'gonfle aucune fenetre", 10, True)}
{t(68, 444, INK, "disjonction / hors catalogue", 11, True)}
{t(300, 444, SUB, "T9999 et mitre nul : ignores", 10, True)}
{t(68, 468, INK, "comptage cloisonne", 11, True)}
{t(300, 468, SUB, "une detection -&gt; une seule chaine", 10, True)}

{box(48, 508, 1104, 40, VIOLET)}
{t(72, 533, SUB, "Non-regression : Scale 189 (test_coverage_parity) + portail 260 (coverage-parity.test.ts) lisent la MEME fixture. v4.38.87.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "coverage_parity.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
