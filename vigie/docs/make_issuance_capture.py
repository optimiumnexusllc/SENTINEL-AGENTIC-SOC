#!/usr/bin/env python3
"""Génère docs/screenshots/issuance.png : registre d'émissions de relevés
(table append-only, tenant-scopée) — preuve qu'un relevé a été émis, par qui,
avec quelle empreinte, scellé et horodaté. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B"


def box(x, y, w, h, title, lines, accent):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+18}" y="{y+30}" fill="{INK}" font-size="15" font-weight="700">{title}</text>'
    yy = y + 54
    for ln in lines:
        s += f'<text x="{x+18}" y="{yy}" fill="{SUB}" font-size="12.5">{ln}</text>'
        yy += 21
    return s


def arrow(x1, y, x2, label, color):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-12}" y2="{y}" stroke="{color}" stroke-width="2"/>'
            f'<path d="M {x2-12} {y-6} L {x2} {y} L {x2-12} {y+6} Z" fill="{color}"/>'
            f'<text x="{(x1+x2)//2}" y="{y-12}" fill="{SUB}" font-size="12" text-anchor="middle">{label}</text>')


# Lignes du registre (illustratives)
ROWS = [
    ("2026-12-23 14:58", "u-acme-admin", "3f9a…c201", "scellé", "horodaté"),
    ("2026-12-21 09:12", "u-acme-admin", "7b02…11de", "scellé", "—"),
    ("2026-12-18 17:40", "platform-svc", "a1c4…9f33", "scellé", "horodaté"),
]
row_svg = ""
ry = 402
for ts, who, dig, sgn, tsr in ROWS:
    row_svg += f'<text x="60" y="{ry}" fill="{SUB}" font-size="12.5" font-family="monospace">{ts}</text>'
    row_svg += f'<text x="240" y="{ry}" fill="{INK}" font-size="12.5">{who}</text>'
    row_svg += f'<text x="440" y="{ry}" fill="{CYAN}" font-size="12.5" font-family="monospace">{dig}</text>'
    row_svg += f'<text x="640" y="{ry}" fill="{GREEN}" font-size="12.5">{sgn}</text>'
    tsr_color = GREEN if tsr != "—" else SUB
    row_svg += f'<text x="800" y="{ry}" fill="{tsr_color}" font-size="12.5">{tsr}</text>'
    ry += 28

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="52" fill="{INK}" font-size="24" font-weight="700">Registre d'émissions de relevés de conformité</text>
<text x="40" y="80" fill="{CYAN}" font-size="14">Table append-only, tenant-scopée (RLS) · trace inaltérable de chaque relevé émis · UPDATE/DELETE révoqués</text>

{box(40, 120, 360, 170, "1 · POST /compliance/issue", ["acteur = identité OIDC (sub)", "empreinte = SHA-256 du contenu", "tente l'horodatage RFC 3161", "-> reçu {id, digest, signé, horodaté}"], CYAN)}
{box(490, 120, 360, 170, "2 · INSERT append-only", ["report_issuance (sous RLS)", "WITH CHECK tenant_id = app_tenant()", "REVOKE UPDATE, DELETE FROM vigie_app", "-> preuve probante inaltérable"], VIOLET)}
{box(940, 120, 300, 170, "3 · GET /issuances", ["historique du tenant", "plus récents d'abord", "jamais les lignes d'un autre tenant"], GREEN)}

{arrow(400, 205, 490, "insert", CYAN)}
{arrow(850, 205, 940, "lecture", VIOLET)}

<rect x="40" y="330" width="1200" height="150" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="356" fill="{INK}" font-size="14" font-weight="700">report_issuance — extrait (tenant courant)</text>
<text x="60" y="376" fill="{SUB}" font-size="11.5" font-weight="700">émis le</text>
<text x="240" y="376" fill="{SUB}" font-size="11.5" font-weight="700">acteur</text>
<text x="440" y="376" fill="{SUB}" font-size="11.5" font-weight="700">empreinte</text>
<text x="640" y="376" fill="{SUB}" font-size="11.5" font-weight="700">sceau</text>
<text x="800" y="376" fill="{SUB}" font-size="11.5" font-weight="700">horodatage</text>
{row_svg}

<text x="60" y="516" fill="{GREEN}" font-size="13">Contrôle RLS 6/7 : isolation tenant + append-only (UPDATE/DELETE refusés) validés sur PostgreSQL.</text>
<text x="40" y="544" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · compliance.service.issue() · packages/db/schema.sql</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "issuance.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
