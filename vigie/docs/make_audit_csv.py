#!/usr/bin/env python3
"""docs/screenshots/audit-csv.png : export CSV (RFC 4180) de la piste d'audit —
a remettre a un auditeur. GET /audit/export.csv + lien portail via BFF."""
import os
import cairosvg

W, H = 1180, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER = "#22D3EE", "#22C55E", "#F59E0B"
MONO = "DejaVu Sans Mono,monospace"


def panel(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


csv_lines = [
    "at,actor,action,target,detail",
    '2026-12-26T10:17:04Z,u-alpha,risk_accept,vulnerability,"{""id"":""v1"",""reason"":""patch, bientôt""}"',
    "2026-12-26T10:12:51Z,u-alpha,vuln_recompute,vulnerability,",
    '2026-12-26T09:58:30Z,u-alpha,soar_block_ip,incident,"{""ip"":""203.0.113.5""}"',
]
csv_svg = ""
for i, line in enumerate(csv_lines):
    col = CYAN if i == 0 else INK
    disp = line if len(line) <= 92 else line[:92] + "…"
    csv_svg += t(64, 182 + i * 26, col, disp, 11, True, "700" if i == 0 else "400")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Export CSV de la piste d'audit — un fichier à remettre à l'auditeur", 20, False, "700")}
{t(40, 72, CYAN, "GET /audit/export.csv (rôle admin) — RFC 4180, échappement correct, sérialisation PURE et testée", 13)}

{panel(40, 100, 1100, 150, "#24324d")}
{t(64, 130, SUB, "piste-audit-vigie.csv", 12, True, "700")}
<line x1="64" y1="146" x2="1116" y2="146" stroke="#2a3a57"/>
{csv_svg}

{panel(40, 268, 540, 150, GREEN)}
{t(64, 298, INK, "RFC 4180 par construction", 13, False, "700")}
{t(64, 326, GREEN, "✔", 12, False, "700")}{t(86, 326, SUB, "virgule/guillemet/saut de ligne -> champ entre guillemets", 11)}
{t(64, 350, GREEN, "✔", 12, False, "700")}{t(86, 350, SUB, "guillemets internes doublés ; détail JSON en 1 cellule", 11)}
{t(64, 374, GREEN, "✔", 12, False, "700")}{t(86, 374, SUB, "lignes terminées en CRLF ; échappement sans regex", 11)}
{t(64, 398, GREEN, "✔", 12, False, "700")}{t(86, 398, SUB, "target/détail nuls -> cellule vide", 11)}

{panel(600, 268, 540, 150, CYAN)}
{t(624, 298, INK, "Au portail", 13, False, "700")}
<rect x="624" y="316" width="220" height="32" rx="8" fill="#0e1b33" stroke="{CYAN}"/>
{t(640, 338, CYAN, "⭳ Exporter en CSV", 13, False, "700")}
{t(624, 374, SUB, "Lien dans la page Administration ; téléchargé", 11)}
{t(624, 392, SUB, "via le BFF (jeton de session, jamais exposé).", 11)}

{panel(40, 434, 1100, 48, AMBER)}
{t(64, 463, SUB, "Même lecture que /audit : tenant-scopé (RLS), réservé admin, filtres limit/action. On LIT, on AFFICHE, on EXPORTE.", 12)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "audit-csv.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
