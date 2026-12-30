#!/usr/bin/env python3
"""docs/screenshots/unlock_guide.png : comment deverrouiller la plateforme, et le correctif
de lock-status (seuil interpole + consigne de deverrouillage actionnable)."""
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
{t(40, 46, INK, "Deverrouiller la plateforme : la bonne commande", 22, False, "700")}
{t(40, 72, SUB, "Le verrou est la PRESENCE du drapeau /var/lib/sentinel-soc/autolock/locked (nginx : if -f LOCK_FLAG -&gt; 503).", 12)}

{box(40, 96, 1100, 86, GREEN)}
{t(64, 126, INK, "Deverrouillage", 13.5, False, "700")}
{t(64, 154, GREEN, "sudo sentinel-soc unlock", 15, True, "700")}
{t(430, 154, SUB, "supprime le drapeau ET reinitialise le compteur d'inactivite.", 11)}
{t(64, 174, SUB, "Verrou PoC (evaluation) : la meme commande demande le code super-administrateur.", 10.5)}

{box(40, 198, 540, 150, RED)}
{t(64, 226, RED, "A NE PAS faire", 12.5, False, "700")}
{t(64, 252, SUB, "Editer le drapeau avec nano : le fichier reste", 10.5, True)}
{t(64, 270, SUB, "present -&gt; toujours verrouille (le contenu", 10.5, True)}
{t(64, 288, SUB, "ne compte pas).", 10.5, True)}
{t(64, 314, SUB, "Le supprimer a la main (rm) : le minuteur", 10.5, True)}
{t(64, 332, SUB, "d'inactivite le recree -&gt; re-verrouillage.", 10.5, True)}

{box(600, 198, 540, 150, CYAN)}
{t(624, 226, CYAN, "Diagnostic", 12.5, False, "700")}
{t(624, 252, SUB, "sudo sentinel-soc lock-status", 11, True, "700")}
{t(624, 278, SUB, "Etat plateforme   VERROUILLEE", 10, True)}
{t(624, 296, SUB, "Verrouillage auto oui (seuil 30 min)", 10, True)}
{t(624, 314, GREEN, "Deverrouillage    sudo sentinel-soc unlock", 10, True, "700")}

{box(40, 366, 1100, 86, VIOLET)}
{t(64, 394, INK, "Correctif lock-status (v4.38.13)", 13.5, False, "700")}
{t(64, 420, SUB, "• Le seuil s'interpole desormais (bug : guillemets simples affichaient le litteral ${{AUTOLOCK_IDLE_MINUTES}}).", 11)}
{t(64, 440, SUB, "• Verrouillee, la sortie donne la commande de deverrouillage actionnable. Test tests/test_lock_status.sh : 4 cas.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "unlock_guide.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
