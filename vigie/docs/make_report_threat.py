#!/usr/bin/env python3
"""docs/screenshots/report_threat.png : la synthese du rapport executif remonte desormais la
MENACE (campagne d'attaque persistante) en lecture direction, avant l'exposition. v4.38.39."""
import os
import cairosvg

W, H = 1180, 470
PAPER, INK, SUB, LINE = "#ffffff", "#15202b", "#5b6b7a", "#e1e8ef"
NAVY, RED, GREEN, AMBER = "#0B1F3A", "#B42318", "#1E8E4E", "#B5791A"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def t(x, y, c, s, size=12, weight="400"):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="Inter,Segoe UI,sans-serif">{esc(s)}</text>'


# (texte, couleur_puce, emphase)
lines = [
    ("Note globale B (score 86/100).", NAVY, False),
    ("Reponse aux incidents : MTTA 20 min, MTTR 120 min.", SUB, False),
    ("Remediation des vulnerabilites : MTTR 480 min.", SUB, False),
    ("Menace : campagne d'attaque active sur T1110 depuis 2 j", RED, True),
    ("    — compromission possible en cours, a investiguer.", RED, False),
    ("Exposition : surface d'administration restreinte a une plage — conforme.", GREEN, False),
]
rr = ""
y = 200
for txt, col, emph in lines:
    if not txt.startswith("    "):
        rr += f'<circle cx="74" cy="{y-4}" r="3" fill="{col}"/>'
    rr += t(92, y, INK if not emph else col, txt, 12.5, "700" if emph else "400")
    y += 32

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{PAPER}"/>
<rect x="0" y="0" width="{W}" height="6" fill="{NAVY}"/>
{t(56, 52, SUB, "SENTINEL-AGENTIC-SOC · Vigie — Rapport executif (extrait)", 12)}
{t(56, 92, INK, "Synthese", 24, "700")}
{t(56, 120, SUB, "3 a 5 lignes deterministes : memes entrees -> meme texte. Une campagne d'attaque persistante remonte en MENACE, avant l'exposition.", 12)}

<rect x="56" y="162" width="1068" height="214" rx="8" fill="#f7fafc" stroke="{LINE}"/>
{rr}

{t(56, 408, SUB, "La ligne \u00ab Menace \u00bb nomme la campagne la plus recemment active (technique + duree) ; meme controle deterministe que la penalite de", 10.5)}
{t(56, 426, SUB, "scorecard et la tuile analyste (une source). Absente si aucune campagne persistante. Non-regression : API 439, RLS 19, portail 217. v4.38.39.", 10.5)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "report_threat.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
