#!/usr/bin/env python3
"""docs/screenshots/regtimer_summary.png : synthese transverse des echeances reglementaires
-- la prochaine echeance actionnable + decompte par etat. v4.38.69."""
import os
import cairosvg

W, H = 1180, 470
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, weight="400", mono=False):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>')


regimes = [
    ("CRA art. 14 — incident", "early_warning +24h", "DEPASSE de 2 h", RED),
    ("NIS2 art. 23 — incident significatif", "early_warning +24h", "imminent : 3.1 h", AMBER),
    ("NIS2 art. 23 — incident significatif", "notification +72h", "dans 51.1 h", SUB),
    ("RGPD art. 33 — violation de donnees", "notification +72h", "dans 51.1 h", SUB),
]
ry = 252
body = ""
for label, step, note, col in regimes:
    body += box(60, ry, 1060, 40, "#24324a", "#0b1220")
    body += f'<rect x="60" y="{ry}" width="3" height="40" fill="{col}"/>'
    body += t(80, ry + 25, INK, label, 11.5, "400")
    body += t(560, ry + 25, SUB, step, 10.5, "400", True)
    body += t(880, ry + 25, col, note, 10.5, "700")
    ry += 48

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Minuteur reglementaire : synthese transverse des echeances", 21, "700")}
{t(40, 72, SUB, "Au-dela du detail par regime : la PROCHAINE echeance actionnable (la plus proche non depassee, tous regimes confondus) et le decompte par etat.", 10.6)}
{t(40, 90, SUB, "Repond d'un coup d'oeil : << que dois-je notifier, et dans combien de temps ? >>. Calcul deterministe (NIS2 art.23, CRA art.14, DORA art.19, RGPD art.33).", 10.6)}

{box(40, 118, 1080, 58, AMBER)}
{t(62, 142, AMBER, "Prochaine echeance : NIS2 art. 23 / early_warning dans 3.1 h (<= 2026-12-14T03:40Z)", 13, "700")}
{t(62, 164, SUB, "1 deja DEPASSEE (CRA alerte precoce) - 1 imminente - 2 a venir. 3 regimes applicables.", 10.5)}

{box(40, 192, 340, 50, RED)}
{t(62, 214, RED, "1 depassee", 13, "700")}
{t(62, 232, SUB, "action requise immediatement", 10)}
{box(400, 192, 340, 50, AMBER)}
{t(422, 214, AMBER, "1 imminente (<= 6 h)", 13, "700")}
{t(422, 232, SUB, "a preparer sans attendre", 10)}
{box(760, 192, 360, 50, CYAN)}
{t(782, 214, CYAN, "2 a venir", 13, "700")}
{t(782, 232, SUB, "planifiees", 10)}

{body}

{t(40, 458, SUB, "Synthese dans la console (/api/regtimer) et en tete du rendu texte. Degradation honnete si le pack absent. Content 87. v4.38.69.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "regtimer_summary.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
