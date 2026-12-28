#!/usr/bin/env python3
"""docs/screenshots/report.png : rapport exécutif imprimable du tenant,
dérivé de GET /dashboard/report (page portail /reports, export PDF)."""
import os
import cairosvg

W, H = 1180, 600
PAPER, INK, SUB, LINE = "#f7f9fc", "#0b1220", "#49607a", "#c7d3e0"
GREEN, AMBER, RED, CYAN = "#1f9d55", "#b7791f", "#c53030", "#2b6cb0"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


summary = [
    "Note globale B (score 81/100).",
    "Réponse aux incidents : MTTA 18 min, MTTR 142 min.",
    "Remédiation des vulnérabilités : MTTR 9,2 h.",
    "Priorité : 1 vulnérabilité P1 hors délai de remédiation — à traiter sans attendre.",
    "2 acquittements et 1 résolution d'incident en dépassement ; 3 vulnérabilités hors délai SLA.",
]
srows = ""
for i, line in enumerate(summary):
    srows += t(84, 206 + i * 22, INK, "• " + line, 12)

# petit tableau par gravité incidents
inc_rows = [("S1", "1", "1"), ("S2", "2", "1"), ("S3", "4", "0")]
vln_rows = [("P1", "3", "1"), ("P2", "6", "2"), ("P3", "12", "0")]


def table(x, y, title, rows):
    out = t(x, y, INK, title, 13, False, "700")
    out += f'<rect x="{x}" y="{y+12}" width="300" height="26" fill="#eef2f7" stroke="{LINE}"/>'
    out += t(x + 12, y + 29, SUB, "Catégorie", 10, False, "700")
    out += t(x + 150, y + 29, SUB, "Ouverts", 10, False, "700")
    out += t(x + 230, y + 29, SUB, "Dépass.", 10, False, "700")
    for j, (cat, o, ov) in enumerate(rows):
        ry = y + 12 + 26 * (j + 1)
        out += f'<rect x="{x}" y="{ry}" width="300" height="24" fill="{PAPER}" stroke="{LINE}"/>'
        out += t(x + 12, ry + 16, INK, cat, 11, True)
        out += t(x + 150, ry + 16, INK, o, 11, True)
        col = RED if ov != "0" else SUB
        out += t(x + 230, ry + 16, col, ov, 11, True, "700")
    return out


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{PAPER}"/>
<rect x="40" y="36" width="1100" height="2" fill="{CYAN}"/>
{t(60, 72, INK, "Rapport de sécurité — tenant acme-corp", 24, False, "800")}
{t(60, 98, SUB, "Généré le 28/12/2026 17:30 · Note B (81/100) · SENTINEL-AGENTIC-SOC / Vigie", 12)}
<rect x="980" y="48" width="160" height="40" rx="6" fill="#eef2f7" stroke="{CYAN}"/>
{t(1060, 74, CYAN, "Imprimer / PDF", 12, False, "700", "middle")}

{t(60, 150, INK, "Synthèse", 16, False, "700")}
<rect x="60" y="162" width="1080" height="134" rx="8" fill="#ffffff" stroke="{LINE}"/>
{srows}

{t(60, 330, INK, "Réponse aux incidents", 15, False, "700")}
{t(60, 352, SUB, "MTTA 18 min · MTTR 142 min · 7 résolus · 2 en attente · 2 ack en retard · 1 résolution en retard · 0 non assigné", 11)}
{table(60, 372, "Par gravité", inc_rows)}

{t(620, 330, INK, "Remédiation des vulnérabilités", 15, False, "700")}
{t(620, 352, SUB, "MTTR 9,2 h · 21 ouvertes · 3 hors SLA · 1 sans responsable", 11)}
{table(620, 372, "Par bande de priorité", vln_rows)}

<rect x="40" y="560" width="1100" height="2" fill="{LINE}"/>
{t(60, 584, SUB, "Document cloisonné par tenant (RLS). Chiffres mesurés et reproductibles. Synthèse narrative déterministe (même état → même texte).", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "report.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
