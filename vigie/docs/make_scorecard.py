#!/usr/bin/env python3
"""docs/screenshots/scorecard.png : carte de score tenant (note A→F), capstone
KPI dérivé de GET /dashboard/scorecard."""
import os
import cairosvg

W, H = 1180, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


# Barème (reproduit la logique de scorecard.ts)
weights = [
    ("Incident non acquitté dans les délais", "-5"),
    ("Incident non résolu dans les délais", "-5"),
    ("Vulnérabilité hors délai de remédiation", "-4"),
    ("Incident ouvert sans analyste", "-2"),
    ("Vulnérabilité ouverte sans responsable", "-1"),
]
wrows = ""
for i, (label, pts) in enumerate(weights):
    y = 276 + i * 23
    wrows += t(64, y, SUB, label, 11)
    wrows += t(556, y, AMBER, pts, 11, True, "700", "end")

grades = [("A", "≥90", GREEN), ("B", "≥80", GREEN), ("C", "≥70", AMBER), ("D", "≥60", AMBER), ("F", "&lt;60", RED)]
grow = ""
for i, (g, thr, col) in enumerate(grades):
    x = 624 + i * 100
    grow += f'<rect x="{x}" y="232" width="86" height="60" rx="8" fill="{PANEL}" stroke="{col}"/>'
    grow += t(x + 43, 262, col, g, 24, True, "700", "middle")
    grow += t(x + 43, 282, SUB, thr, 10, False, "400", "middle")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Carte de score du tenant — capstone KPI", 22, False, "700")}
{t(40, 74, SUB, "GET /dashboard/scorecard — unifie réponse incidents + remédiation vulnérabilités en une note globale déterministe (A→F).", 12)}

<rect x="40" y="96" width="340" height="120" rx="14" fill="{PANEL}" stroke="{GREEN}"/>
{t(210, 150, GREEN, "B", 64, True, "700", "middle")}
{t(210, 182, INK, "score 81 / 100", 16, True, "600", "middle")}
{t(210, 204, SUB, "exemple : 2 ack + 1 résolution + 1 vuln en retard", 9, False, "400", "middle")}

{box(400, 96, 740, 120, CYAN)}
{t(424, 124, INK, "KPI unifiés (par tenant, RLS)", 13, False, "700")}
{t(424, 150, SUB, "Incidents : MTTA · MTTR · ack en retard · résolution en retard · non assignés", 12, True)}
{t(424, 174, SUB, "Vulnérabilités : MTTR · ouvertes · hors SLA · sans responsable", 12, True)}
{t(424, 200, SUB, "Constats listés seulement pour les dimensions en défaut. MTTA/MTTR null si aucun échantillon.", 10)}

{box(40, 228, 540, 160, AMBER)}
{t(64, 250, INK, "Barème (100 − pénalités pondérées, déterministe)", 13, False, "700")}
{wrows}
{t(64, 380, SUB, "Les dépassements de SLA pèsent plus que l'absence d'assignation.", 10)}

{box(600, 210, 540, 178, VIOLET)}
{t(624, 228, INK, "Note", 13, False, "700")}
{grow}
{t(624, 324, SUB, "Reproductible : même entrée → même note. Aucune donnée -> A / 100.", 11)}
{t(624, 346, SUB, "Tenant-scopé : isolation RLS. Un tenant ne voit que sa propre note.", 11)}
{t(624, 372, SUB, "Capstone : unifie MTTA/MTTR incidents + MTTR remédiation + SLA.", 11)}

{box(40, 400, 1100, 60, CYAN)}
{t(64, 426, INK, "Ce que regarde un client SOCaaS en premier", 13, False, "700")}
{t(64, 448, SUB, "Une seule note santé, chiffrée et auditable, qui agrège les deux promesses d'un SOC managé : répondre vite et remédier vite.", 11)}

{box(40, 472, 1100, 54, GREEN)}
{t(64, 498, SUB, "Pur (buildScorecard, testé 4 cas) + e2e (note dégradée pour A, parfaite pour B). API 319 · portail 147. Surface : badge sur l'accueil du portail.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "scorecard.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
