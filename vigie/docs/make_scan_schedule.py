#!/usr/bin/env python3
"""docs/screenshots/scan-schedule.png : scan de notifications planifié —
CronJob horaire -> jeton machine -> POST /notifications/scan-all (tous tenants)."""
import os
import cairosvg

W, H = 1180, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, BLUE = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#60A5FA"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


def arrow(x1, y1, x2, y2, col=CYAN):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="2" marker-end="url(#a)"/>'


steps = [
    ("CronJob (17 * * * *)", "horaire · Forbid", BLUE, "Kubernetes"),
    ("Jeton machine", "client_credentials", VIOLET, "Keycloak · rôle platform"),
    ("POST /notifications/scan-all", "tous les tenants actifs", GREEN, "API Vigie"),
    ("Outbox par tenant", "idempotent · RLS", AMBER, "1 ouverte / motif"),
]
sx, sw, sgap = 40, 258, 20
flow = ""
for i, (label, detail, col, sub2) in enumerate(steps):
    x = sx + i * (sw + sgap)
    flow += box(x, 118, sw, 90, col)
    flow += t(x + 16, 146, INK, label, 13, False, "700")
    flow += t(x + 16, 168, SUB, detail, 11, True)
    flow += t(x + 16, 190, SUB, sub2, 10)
    if i < len(steps) - 1:
        flow += arrow(x + sw, 163, x + sw + sgap, 163)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Scan de notifications planifié (automatisation)", 22, False, "700")}
{t(40, 74, SUB, "Un SOC managé n'attend pas qu'on appelle le scan. Un CronJob horaire balaie tous les tenants et remplit l'outbox tout seul.", 12)}

{flow}

{box(40, 240, 540, 150, GREEN)}
{t(64, 266, INK, "Sûr par conception", 13, False, "700")}
{t(64, 292, SUB, "• Idempotent : un re-scan ou un chevauchement ne crée", 11)}
{t(76, 310, SUB, "aucun doublon (index unique partiel + ON CONFLICT).", 11)}
{t(64, 334, SUB, "• concurrencyPolicy: Forbid — pas de Jobs en double.", 11)}
{t(64, 356, SUB, "• Chaque scan reste isolé sous le RLS de son tenant ;", 11)}
{t(76, 374, SUB, "l'énumération lit le registre global (hors RLS).", 11)}

{box(600, 240, 540, 150, VIOLET)}
{t(624, 266, INK, "Mêmes garanties que les CronJobs existants", 13, False, "700")}
{t(624, 292, SUB, "• Jeton machine Keycloak (client_credentials), rôle", 11)}
{t(636, 310, SUB, "platform ; secret via OpenBao, jamais journalisé.", 11)}
{t(624, 334, SUB, "• Pod durci : non-root, FS lecture seule, caps drop.", 11)}
{t(624, 356, SUB, "• Rendu validé : overlays prod / active-active /", 11)}
{t(636, 374, SUB, "active-passive — 33 ressources, kubeconform 0 invalide.", 11)}

{box(40, 408, 1100, 54, CYAN)}
{t(64, 434, INK, "La boucle managée tourne désormais seule", 13, False, "700")}
{t(64, 456, SUB, "mesurer → noter → livrer → alerter, déclenché à l'heure sans intervention. POST /notifications/scan-all (rôle platform). API 330 · RLS 15/15.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "scan-schedule.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
