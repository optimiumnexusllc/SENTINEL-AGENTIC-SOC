#!/usr/bin/env python3
"""docs/screenshots/worklist.png : worklist « a traiter » du tenant, derivee de
GET /dashboard/worklist : les elements reellement en depassement, tries."""
import os
import cairosvg

W, H = 1180, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def panel(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


vulns = [
    ("CVE-2026-4821", "P1", "3 j 6 h"),
    ("CVE-2026-3310", "P1", "1 j 2 h"),
    ("CVE-2026-2290", "P2", "5 h"),
]
incs = [
    ("WZ-1042", "S1", "2 h"),
    ("WZ-1039", "S2", "1 h"),
]
vrows = ""
for i, (cve, band, delay) in enumerate(vulns):
    y = 206 + i * 30
    vrows += t(64, y, INK, cve, 12, True)
    vrows += f'<rect x="230" y="{y - 13}" width="30" height="18" rx="5" fill="{RED}"/>'
    vrows += t(237, y, "#06101d", band, 10, False, "700")
    vrows += t(300, y, SUB, "retard", 11)
    vrows += t(348, y, AMBER, delay, 12, True, "700")

irows = ""
for i, (ref, sev, delay) in enumerate(incs):
    y = 206 + i * 30
    irows += t(624, y, INK, ref, 12, True)
    col = RED if sev == "S1" else AMBER
    irows += f'<rect x="724" y="{y - 13}" width="30" height="18" rx="5" fill="{col}"/>'
    irows += t(731, y, "#06101d", sev, 10, False, "700")
    irows += t(794, y, SUB, "retard", 11)
    irows += t(842, y, AMBER, delay, 12, True, "700")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail — Accueil : worklist « a traiter »", 22, False, "700")}

{panel(40, 70, 1100, 46, AMBER)}
{t(64, 99, AMBER, "Posture : a traiter — 3 vulnerabilite(s) hors delai SLA · 2 incident(s) non acquitte(s) dans les delais", 14, False, "700")}

{panel(40, 140, 540, 170, RED)}
{t(64, 170, INK, "Vulnerabilites hors delai SLA (3)", 14, False, "700")}
<line x1="64" y1="182" x2="556" y2="182" stroke="#2a3a57"/>
{vrows}
{t(64, 300, SUB, "Triees du plus en retard au moins en retard ; lien -> /vulnerabilities.", 10)}

{panel(600, 140, 540, 170, VIOLET)}
{t(624, 170, INK, "Incidents non acquittes dans les delais (2)", 14, False, "700")}
<line x1="624" y1="182" x2="1116" y2="182" stroke="#2a3a57"/>
{irows}
{t(624, 300, SUB, "Meme logique de depassement que /incidents/sla ; lien -> /incidents.", 10)}

{panel(40, 340, 1100, 90, CYAN)}
{t(64, 368, INK, "GET /v1/dashboard/worklist", 13, True, "700")}
{t(64, 392, SUB, "Elements REELLEMENT en depassement (statut overdue), avec overdue_seconds. Fait le pont", 12)}
{t(64, 412, SUB, "entre le verdict de posture et l'action. Reutilise slaStatus / ackStatus (source unique).", 12)}

{panel(40, 452, 1100, 76, GREEN)}
{t(64, 480, INK, "Isolation tenant", 13, False, "700")}
{t(64, 504, SUB, "Lecture RLS tenant-scopee : un autre tenant obtient une worklist vide. Charge seulement si la posture degrade.", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "worklist.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
