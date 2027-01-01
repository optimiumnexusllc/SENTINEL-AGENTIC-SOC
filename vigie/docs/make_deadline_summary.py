#!/usr/bin/env python3
"""docs/screenshots/deadline_summary.png : bandeau de synthese transverse des echeances
reglementaires sur le portail Vigie (prochaine action + arriere). v4.38.70."""
import os
import cairosvg

W, H = 1180, 420
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, AMBER, RED = "#22D3EE", "#F59E0B", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, weight="400", mono=False):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>')


rows = [
    ("En retard", "WZ-OVER", "NIS2 art. 23", "notification", "DEPASSE 5 h", RED),
    ("Bientot du", "WZ-1", "NIS2 art. 23", "early_warning", "3 h", AMBER),
    ("A venir", "WZ-2", "RGPD art. 33", "notification", "51 h", SUB),
]
ry = 252
body = ""
for state, inc, reg, step, reste, col in rows:
    body += box(60, ry, 1060, 38, "#24324a", "#0b1220")
    body += f'<rect x="60" y="{ry}" width="3" height="38" fill="{col}"/>'
    body += t(80, ry + 24, col, state, 11, "700")
    body += t(220, ry + 24, INK, inc, 11, "400", True)
    body += t(380, ry + 24, SUB, reg, 11)
    body += t(640, ry + 24, SUB, step, 11, "400", True)
    body += t(980, ry + 24, col, reste, 11, "700")
    ry += 46

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail : synthese transverse des echeances reglementaires", 21, "700")}
{t(40, 72, SUB, "Un bandeau deterministe (serveur) coiffe le compte a rebours vivant : la PROCHAINE echeance actionnable, tous incidents et regimes confondus, et l'arriere.", 10.6)}
{t(40, 90, SUB, "Analogue plateforme de sentinel_reg_timer.summary(). Le tableau garde le tic a la seconde ; le bandeau repond << quoi d'abord ? >>.", 10.6)}

{box(40, 120, 1080, 56, RED)}
{t(62, 152, RED, "Prochaine : NIS2 art. 23 / early_warning dans 3 h  ·  1 depassee(s), 1 imminente(s)", 13.5, "700")}

{t(60, 212, SUB, "Compte a rebours vivant (detail) :", 11, "700")}
{body}

{t(40, 406, SUB, "Resume pur et teste (summarizeDeadlines) ; si regtimer est indisponible, l'endpoint remonte 503 -- aucune echeance masquee. API 500, portail 250. v4.38.70.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "deadline_summary.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
