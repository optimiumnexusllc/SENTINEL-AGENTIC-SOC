#!/usr/bin/env python3
"""docs/screenshots/exfil.png : correlation d'exfiltration honnete (T1041) — un gros
volume sortant SEUL ne prouve rien ; il faut acces prealable ET volume sur le meme hote."""
import os
import cairosvg

W, H = 1180, 540
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


def arrow(x1, y1, x2, y2, col=CYAN):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="2" marker-end="url(#a)"/>'


# Deux signaux sur le meme hote web01, dans la fenetre.
sig = ""
rows = [
    ("acces : succes d'auth", "web01", "T1078 / TA0001", GREEN, 150),
    ("egress reseau 3 Mo", "web01", "sortant", CYAN, 190),
    ("egress reseau 4 Mo", "web01", "sortant", CYAN, 230),
]
for label, host, tag, col, y in rows:
    sig += box(56, y, 300, 32, col)
    sig += t(70, y + 20, INK, label, 11, True)
    sig += t(344, y + 20, col, tag, 10, True, "700", "end")
    sig += arrow(356, y + 16, 410, 300, SUB)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Correlation d'exfiltration : acces + volume, jamais le volume seul", 22, False, "700")}
{t(40, 74, SUB, "Un gros transfert sortant n'est pas, SEUL, une exfiltration (une sauvegarde l'est aussi). On ne derive T1041 qu'avec les DEUX preuves.", 12)}

{t(56, 134, SUB, "Signaux sur le meme hote (fenetre glissante)", 12, False, "700")}
{sig}

{box(410, 250, 330, 110, CYAN)}
{t(575, 284, INK, "Detecteur d'exfiltration", 13.5, False, "700", "middle")}
{t(575, 308, SUB, "fenetre glissante 600s", 11, True, "400", "middle")}
{t(575, 326, SUB, "par (tenant, hote)", 11, True, "400", "middle")}
{t(575, 348, GREEN, "cloisonne par tenant", 11, False, "700", "middle")}

{box(760, 250, 376, 70, RED)}
{t(778, 282, INK, "Exfiltration via le canal C2", 13, False, "700")}
{t(778, 304, SUB, "acces prealable + 7 Mo &gt; seuil 5 Mo", 10.5)}
{t(1118, 290, RED, "T1041", 14, True, "700", "end")}
{arrow(740, 300, 756, 290, RED)}

{box(40, 384, 1096, 128, VIOLET)}
{t(64, 414, INK, "Honnete par construction", 14, False, "700")}
{t(64, 440, SUB, "• Volume sortant SEUL (sans acces prealable) -&gt; silence : pourrait etre une sauvegarde legitime. L'IA propose, le controle deterministe tranche.", 11)}
{t(64, 460, SUB, "• Acces + petit volume (&lt; seuil) -&gt; silence. Egress hors fenetre, autre hote, ou autre tenant -&gt; jamais correle.", 11)}
{t(64, 480, SUB, "• Champ d'octets explicite exige ; `bytes` generique seulement si direction sortante ; un booleen n'est jamais un volume.", 11)}
{t(64, 500, SUB, "• Detection derivee = enveloppe OCSF-lite IDENTIQUE -&gt; meme bus, meme enrichissement ATT&amp;CK. Corrélation : 27 tests (dont 10 exfiltration).", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "exfil.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
