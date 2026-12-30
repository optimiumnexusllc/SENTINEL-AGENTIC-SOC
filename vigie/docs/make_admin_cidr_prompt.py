#!/usr/bin/env python3
"""docs/screenshots/admin_cidr_prompt.png : durcissement du defaut ADMIN_CIDR=any.
Invite preflight en install INTERACTIVE ; chemin non-interactif jamais bloque. v4.38.17."""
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


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Durcir le defaut : invite ADMIN_CIDR au bon moment", 22, False, "700")}
{t(40, 72, SUB, "ADMIN_CIDR=any ouvre SSH(22)+API(55000) a tous. En install interactive, l'operateur est invite a restreindre - sans jamais bloquer l'automatisation.", 11.5)}

{box(48, 104, 700, 200, AMBER)}
{t(70, 130, AMBER, "Install INTERACTIVE (TTY)", 12.5, False, "700")}
{t(70, 158, SUB, "[warn] ADMIN_CIDR=any : SSH et API 55000 ouverts a tous", 10.8, True)}
{t(70, 182, INK, "Plage d administration (SSH 22 + API 55000) - CIDR/IPv4,", 10.8, True)}
{t(70, 200, INK, "ex. 203.0.113.0/24, ou Entree pour LAISSER OUVERT A TOUS :", 10.8, True)}
{t(70, 224, GREEN, "203.0.113.0/24", 11, True, "700")}
{t(70, 250, GREEN, "[ok] ADMIN_CIDR fixe a '203.0.113.0/24'", 10.8, True, "700")}
{t(70, 268, SUB, "    - surface admin restreinte", 10.8, True)}
{t(70, 290, SUB, "Saisie invalide -> re-demande (3 essais) ; Entree -> confirme.", 10.5, True)}

{box(764, 104, 372, 200, GREEN)}
{t(786, 130, GREEN, "Install NON-INTERACTIVE", 12.5, False, "700")}
{t(786, 156, SUB, "pipe (curl|bash), --yes, dry-run", 10.8, True)}
{t(786, 182, INK, "[warn] ADMIN_CIDR=any : ...", 10.5, True)}
{t(786, 206, INK, "(trace conservee)", 10.5, True)}
{t(786, 236, GREEN, "-> AUCUN blocage", 11.5, True, "700")}
{t(786, 258, SUB, "l'install automatisee", 10.5, True)}
{t(786, 274, SUB, "continue comme avant.", 10.5, True)}

{box(48, 320, 1088, 56, VIOLET)}
{t(72, 342, INK, "Couture testable _is_interactive_install", 12.5, False, "700")}
{t(72, 362, SUB, "La branche interactive est exercee sans pseudo-TTY : la couture est surchargee dans les tests.", 11)}

{box(48, 392, 1088, 54, CYAN)}
{t(72, 424, SUB, "Non-regression tests/test_admin_cidr_prompt.sh (13/13) : validateur CIDR (octets/prefixe), non-blocage auto, adoption/confirmation/re-demande. v4.38.17.", 10.8)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "admin_cidr_prompt.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
