#!/usr/bin/env python3
"""docs/screenshots/firewall_drift.png : detection de derive modele(conf) <-> etat reel UFW.
Signale regle residuelle (port hors modele) et port du modele absent. v4.38.17."""
import os
import cairosvg

W, H = 1180, 440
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
{t(40, 46, INK, "Detection de derive pare-feu : modele vs etat reel UFW", 22, False, "700")}
{t(40, 72, SUB, "Le recap lit l'etat REEL d'UFW (ufw status) et le compare au modele (ports ouverts par la conf). Toute divergence est signalee.", 11.5)}

{box(48, 100, 350, 230, CYAN)}
{t(70, 126, CYAN, "Modele (conf)", 12.5, False, "700")}
{t(70, 152, INK, "22    SSH admin", 11, True)}
{t(70, 174, INK, "55000 API manager", 11, True)}
{t(70, 196, INK, "443   Console web", 11, True)}
{t(70, 218, INK, "80    Redirection", 11, True)}
{t(70, 240, INK, "1514  Agents evts", 11, True)}
{t(70, 262, INK, "1515  Agents enrol", 11, True)}
{t(70, 300, SUB, "6 ports attendus", 10.5, True)}

{box(414, 100, 722, 230, AMBER)}
{t(436, 126, AMBER, "Etat reel UFW (ufw status)", 12.5, False, "700")}
{t(436, 154, GREEN, "Derive conf&lt;-&gt;UFW : aucune (conforme)", 11, True, "700")}
{t(436, 172, SUB, "   -&gt; les 6 ports presents, rien en trop", 10.3, True)}
{t(436, 202, RED, "[!] Derive : ports ouverts HORS modele : 8080", 11, True, "700")}
{t(436, 220, SUB, "   -&gt; regle residuelle (ouverture oubliee ?)", 10.3, True)}
{t(436, 250, RED, "[!] Derive : ports du modele ABSENTS : 1514 1515", 11, True, "700")}
{t(436, 268, SUB, "   -&gt; collecte agents non atteignable", 10.3, True)}
{t(436, 298, SUB, "UFW inactif -&gt; degradation honnete (etat annonce)", 10.3, True)}

{box(48, 346, 1088, 54, VIOLET)}
{t(72, 378, SUB, "Non-regression tests/test_firewall_drift.sh (5/5) : conforme / regle residuelle / port absent / UFW inactif, via couture _ufw_status_raw. v4.38.17.", 10.8)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "firewall_drift.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
