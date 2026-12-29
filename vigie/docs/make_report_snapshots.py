#!/usr/bin/env python3
"""docs/screenshots/report_snapshots.png : instantanes mensuels du rapport executif
— historique immuable de la note A->F et preuve de production a l'heure."""
import os
import cairosvg

W, H = 1180, 470
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"
GRADE_COL = {"A": GREEN, "B": GREEN, "C": AMBER, "D": AMBER, "F": RED}


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


# Historique mensuel (periode, note, score) — la note s'ameliore avec le temps.
hist = [("2026-07", "D", 62), ("2026-08", "C", 73), ("2026-09", "C", 78),
        ("2026-10", "B", 84), ("2026-11", "A", 91)]
bw, gap = 190, 24
bars = ""
for i, (period, grade, score) in enumerate(hist):
    x = 64 + i * (bw + gap)
    col = GRADE_COL[grade]
    bars += box(x, 150, bw, 110, col)
    bars += t(x + bw / 2, 180, SUB, period, 12, True, "700", "middle")
    bars += t(x + bw / 2, 224, col, grade, 40, False, "800", "middle")
    bars += t(x + bw / 2, 248, SUB, f"score {score}", 10.5, True, "400", "middle")
    if i < len(hist) - 1:
        bars += (f'<line x1="{x + bw}" y1="205" x2="{x + bw + gap}" y2="205" '
                 f'stroke="{CYAN}" stroke-width="2" marker-end="url(#a)"/>')

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Rapport executif : instantanes mensuels", 22, False, "700")}
{t(40, 74, SUB, "Un CronJob gele chaque mois le rapport de chaque tenant : historique immuable de la note A->F et preuve de production a l'heure.", 12)}
{t(64, 128, VIOLET, "report_snapshot — un instantane fige par (tenant, periode), idempotent", 12, True, "700")}
{bars}

{box(64, 300, 1052, 130, CYAN)}
{t(88, 328, INK, "Pourquoi c'est structurant pour un SOC managé", 14, False, "700")}
{t(88, 354, SUB, "• CronJob mensuel (1er du mois) -> POST /dashboard/report/snapshot-all (platform). Gele le MOIS PRECEDENT. Idempotent (1 par tenant/periode).", 11)}
{t(88, 374, SUB, "• Le client lit son historique (GET /report/snapshots) et chaque rapport fige (GET /report/snapshots/2026-11) : la note ne peut plus etre reecrite.", 11)}
{t(88, 394, SUB, "• Preuve que le rapport a bien ete produit a l'echeance (SLA du service). Cloisonne par tenant (RLS, controle 17).", 11)}
{t(88, 414, SUB, "• Tests : helper previousMonthPeriod (bascule d'annee, zero-pad) + e2e (generation, idempotence, lecture, isolation, 404, 403). API 374.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "report_snapshots.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
