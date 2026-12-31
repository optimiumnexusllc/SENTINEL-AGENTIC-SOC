#!/usr/bin/env python3
"""docs/screenshots/report_posture.png : commande 'sentinel-soc report-posture' qui transmet
la posture reseau mesuree au portail Vigie (fermeture OPERATIONNELLE de la boucle). v4.38.29."""
import os
import cairosvg

W, H = 1180, 470
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


def arrow(x1, y, x2, col):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-10}" y2="{y}" stroke="{col}" stroke-width="2"/>'
            f'<path d="M{x2-10},{y-6} L{x2},{y} L{x2-10},{y+6} Z" fill="{col}"/>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "sentinel-soc report-posture : fermeture operationnelle", 21, False, "700")}
{t(40, 72, SUB, "L'installateur SENTINEL transmet lui-meme la posture reseau mesuree au portail Vigie. La boucle n'est plus seulement cote serveur : l'agent pousse la donnee.", 10.8)}

{box(48, 108, 520, 190, CYAN)}
{t(70, 134, GREEN, "$ sudo sentinel-soc report-posture", 11.5, True, "700")}
{t(70, 160, SUB, "ADMIN_CIDR=203.0.113.0/24", 10.3, True)}
{t(70, 182, INK, "corps calcule :", 10.3, True)}
{t(70, 202, VIOLET, '{"admin_surface":"restricted",', 10, True)}
{t(70, 218, VIOLET, ' "admin_cidr":"203.0.113.0/24"}', 10, True)}
{t(70, 244, GREEN, "[ok] posture reseau transmise a Vigie", 10.3, True, "700")}
{t(70, 268, SUB, "PUT /v1/admin/network-posture  (Bearer)", 9.8, True)}

{arrow(572, 200, 616, CYAN)}

{box(620, 108, 516, 190, GREEN)}
{t(642, 134, GREEN, "Portail Vigie — tuile de score", 11.5, False, "700")}
{t(642, 160, SUB, "upsert tenant-scope (RLS), tenant_id", 10, True)}
{t(642, 176, SUB, "depuis l'identite du jeton (§2).", 10, True)}
<rect x="640" y="190" width="476" height="52" rx="6" fill="#0b1220" stroke="{GREEN}"/>
<rect x="640" y="190" width="4" height="52" fill="{GREEN}"/>
{t(656, 212, GREEN, "Surface admin restreinte", 11, False, "700")}
{t(656, 230, SUB, "SSH (22) et API (55000) limites a 203.0.113.0/24", 9.3)}
{t(642, 268, SUB, "any -&gt; open (admin_cidr null) ; plage -&gt; restricted.", 9.8, True)}

{box(48, 314, 1088, 60, AMBER)}
{t(72, 338, INK, "Degradation honnete", 12, False, "700")}
{t(72, 360, SUB, "Sans VIGIE_API_URL / VIGIE_API_TOKEN, la commande affiche le corps et n'echoue PAS : l'installation ne depend jamais de la disponibilite de Vigie.", 10.5)}

{box(48, 390, 1088, 60, CYAN)}
{t(72, 414, INK, "Non-regression tests/test_report_posture.sh (10/10)", 12, False, "700")}
{t(72, 436, SUB, "mapping any/plage, PUT sur le bon endpoint (sans double slash), corps+Bearer, HTTP 500 -> echec, non-configure -> aucun appel. v4.38.29.", 10.3)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "report_posture.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
