#!/usr/bin/env python3
"""docs/screenshots/report_posture_history.png : le rapport executif embarque le journal des
changements de posture, FIGE dans l'instantane mensuel immuable (preuve d'audit). v4.38.34."""
import os
import cairosvg

PAPER, INK, SUB, LINE = "#ffffff", "#15202b", "#5b6b7a", "#e1e8ef"
NAVY, RED, GREEN, AMBER, VIOLET = "#0B1F3A", "#B42318", "#1E8E4E", "#B5791A", "#6D4AC2"
W, H = 1180, 460


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def t(x, y, c, s, size=12, weight="400", mono=False):
    fam = "DejaVu Sans Mono,monospace" if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>'


rows = [
    ("31/12/2026 10:00", "Ouverte a tous", AMBER),
    ("30/12/2026 09:00", "Restreinte (203.0.113.0/24)", GREEN),
    ("28/12/2026 14:30", "Ouverte a tous", AMBER),
]
rr = ""
y = 236
for date, label, col in rows:
    rr += f'<circle cx="86" cy="{y-4}" r="3" fill="{col}"/>'
    rr += t(104, y, SUB, date, 11, "400", True)
    rr += t(300, y, INK, label, 11.5, "600")
    y += 30

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<rect width="{W}" height="{H}" fill="{PAPER}"/>
<rect x="0" y="0" width="{W}" height="6" fill="{NAVY}"/>
{t(56, 52, SUB, "SENTINEL-AGENTIC-SOC · Vigie — Rapport executif mensuel (extrait)")}
{t(56, 92, INK, "Historique de la surface d'administration", 22, "700")}
{t(56, 120, SUB, "Journal des changements de posture, FIGE a la generation du rapport : preuve d'audit immuable pour l'autorite.", 12)}

<rect x="56" y="150" width="1068" height="150" rx="8" fill="#f7fafc" stroke="{LINE}"/>
{t(80, 182, SUB, "date du changement", 10.5, "700")}
{t(300, 182, SUB, "etat de la surface", 10.5, "700")}
<line x1="72" y1="196" x2="1108" y2="196" stroke="{LINE}"/>
{rr}

<rect x="56" y="318" width="524" height="110" rx="8" fill="#fbfdff" stroke="{VIOLET}"/>
{t(80, 346, INK, "Instantane immuable", 13, "700")}
{t(80, 372, SUB, "Le rapport mensuel est scelle (digest) :", 11)}
{t(80, 392, SUB, "au plus un par (tenant, periode), jamais", 11)}
{t(80, 410, SUB, "reecrit. L'historique y est donc fige.", 11)}

<rect x="600" y="318" width="524" height="110" rx="8" fill="#fbfdff" stroke="{GREEN}"/>
{t(624, 346, INK, "Lu a tous les niveaux", 13, "700")}
{t(624, 372, SUB, "Tuile de score -> note -> synthese ->", 11)}
{t(624, 392, SUB, "constats -> HISTORIQUE fige. Chaine de", 11)}
{t(624, 410, SUB, "visibilite souveraine complete. v4.38.34.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "report_posture_history.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
