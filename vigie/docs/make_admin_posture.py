#!/usr/bin/env python3
"""docs/screenshots/admin_posture.png : la posture admin (ADMIN_CIDR) remontee au resume post-install.
ADMIN_CIDR=any ouvrait SSH(22)+API(55000) a tous ; le WARN n'apparaissait qu'au preflight,
jamais dans le resume que l'operateur conserve. v4.38.15."""
import os
import cairosvg

W, H = 1180, 470
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Posture admin remontee au resume post-install", 22, False, "700")}
{t(40, 72, SUB, "La surface admin (SSH 22 + API 55000) est desormais visible dans le resume que l'operateur garde, pas seulement au preflight.", 12)}

{box(48, 108, 540, 150, RED)}
{t(70, 132, RED, "ADMIN_CIDR=any (defaut)", 12.5, False, "700")}
{t(70, 162, SUB, "Resume :", 11, True)}
{t(70, 186, INK, "Posture admin : [!] OUVERTE A TOUS", 12, True, "700")}
{t(70, 206, SUB, "(ADMIN_CIDR=any) - SSH(22)+API(55000)", 11, True)}
{t(70, 224, SUB, "exposes ; durcir : ADMIN_CIDR=&lt;plage&gt;", 11, True)}
{t(70, 242, AMBER, "puis sudo sentinel-soc firewall", 11, True, "700")}

{box(612, 108, 524, 150, GREEN)}
{t(634, 132, GREEN, "ADMIN_CIDR=203.0.113.0/24", 12.5, False, "700")}
{t(634, 162, SUB, "Resume :", 11, True)}
{t(634, 186, INK, "Posture admin : restreinte a", 12, True, "700")}
{t(634, 206, INK, "203.0.113.0/24", 12, True, "700")}
{t(634, 224, SUB, "(SSH(22)+API(55000))", 11, True)}
{t(634, 248, GREEN, "surface d'administration reduite.", 11, True, "700")}

{box(48, 278, 1088, 96, VIOLET)}
{t(72, 306, INK, "Nouvelle sous-commande : sentinel-soc firewall", 13.5, False, "700")}
{t(72, 332, SUB, "• Reapplique le pare-feu UFW selon ADMIN_CIDR apres l'avoir restreint - pas besoin de relancer toute l'installation.", 11)}
{t(72, 352, SUB, "• Cablee au dispatch CLI + listee dans l'aide (sentinel-soc --help). FORCE=1 run_phases firewall.", 11)}

{box(48, 392, 1088, 54, CYAN)}
{t(72, 424, SUB, "Non-regression tests/test_admin_posture.sh (5/5) : l'expression reelle du resume est evaluee pour any et pour une plage ; CLI firewall cablee. v4.38.15.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "admin_posture.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
