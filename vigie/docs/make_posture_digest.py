#!/usr/bin/env python3
"""docs/screenshots/posture_digest.png : la tuile « Posture de detection (plateforme) » du
portail Vigie -- la face portail de `sentinel-soc digest`. Note globale + chiffres cles +
risques en tete, lus depuis le catalogue EXPORTE (posture-digest.json, source unique)."""
import os
import cairosvg

W, H = 1180, 500
BG, CARD, INK, SUB = "#0b1220", "#0d1526", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED, BORDER = "#22D3EE", "#22C55E", "#F59E0B", "#F87171", "#24324a"
SANS = "Inter,Segoe UI,sans-serif"


def t(x, y, c, s, size=13, weight="400", anchor="start", fam=SANS):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}" text-anchor="{anchor}">{s}</text>'


facts = [
    ("Techniques au catalogue", "74"),
    ("Tactiques couvertes", "13/14  (aveugles : TA0042)"),
    ("Completude de detection", "100%  (sans reponse : 0)"),
    ("Sources de collecte", "10  (plus critique : process, source unique de 17)"),
]
risks = [
    (RED, "ELEVE", "1 tactique(s) aveugle(s) : TA0042 Developpement de ressources"),
    (RED, "ELEVE", "process est source unique de 17 technique(s)"),
    (AMBER, "MOYEN", "8 source(s) a point de defaillance unique"),
]

fy = ""
y = 168
for label, val in facts:
    fy += t(60, y, SUB, label + " :", 12.5)
    fy += t(320, y, CYAN, val, 12.5, "700")
    y += 30

ry = ""
y = 330
for col, sev, txt in risks:
    ry += f'<rect x="60" y="{y-15}" width="66" height="22" rx="6" fill="{col}"/>'
    ry += t(93, y, "#0b1220", sev, 10.5, "700", "middle")
    ry += t(140, y, INK, txt, 12.5)
    y += 32

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="{SANS}">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail Vigie : tuile « Posture de detection (plateforme) »", 21, "700")}
{t(40, 72, SUB, "La face portail de sentinel-soc digest : meme synthese, lue depuis le catalogue EXPORTE (posture-digest.json, source unique, garde anti-derive CI).", 11.5)}

<rect x="36" y="96" width="1108" height="328" rx="12" fill="{CARD}" stroke="{BORDER}"/>
{t(60, 134, INK, "Posture de detection — 93/100 (note A)", 18, "700")}
<rect x="60" y="148" width="1060" height="1" fill="{BORDER}"/>
{fy}

<rect x="60" y="300" width="1060" height="1" fill="{BORDER}"/>
{t(60, 292, SUB, "RISQUES EN TETE", 11, "700")}
{ry}

{t(40, 462, SUB, "Niveau plateforme (independant du tenant) · severite en toutes lettres (WCAG) · risques derives des faits, jamais masques.", 11)}
{t(40, 484, SUB, "L'angle validation BAS (runtime operateur) est volontairement absent de l'artefact committe -> export deterministe. Portail 263 tests. v4.38.92.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "posture_digest.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
