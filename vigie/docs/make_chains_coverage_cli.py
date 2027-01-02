#!/usr/bin/env python3
"""docs/screenshots/chains_coverage_cli.png : `sentinel-scale chains --detections --tenant`
superpose la couverture OBSERVEE d'un tenant sur l'inventaire de capacite -- memes semantiques
que le panneau du portail (buildChainCoverage) : actif/inactif, total, ventilation 7/30 j."""
import os
import cairosvg

W, H = 1180, 560
BG, INK = "#0b1220", "#e6edf7"
TERM_BG, TERM_BD = "#0a0f1a", "#1d2b3a"
GREEN, CYAN, AMBER, SUB, PROMPT, VIOLET, RED, DIM = (
    "#22C55E", "#22D3EE", "#F59E0B", "#9bb3c7", "#7ee787", "#A78BFA", "#F87171", "#5b6b7d")
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, c, s, size=12, weight="400"):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{MONO}" xml:space="preserve">{s}</text>'


# (actif, tactique, motif, technique, sev-couleur, sev, compteur)
rows = [
    (False, "TA0003 Persistance      ", "prise de pied           ", "T1547", GREEN, "elevee", "—"),
    (False, "TA0004 Elevation priv.  ", "compte cree puis elev.  ", "T1068", RED, "critique", "—"),
    (True,  "TA0005 Evasion defensive", "alteration des defenses ", "T1562", GREEN, "elevee", "1 (7j 0 · 30j 0)"),
    (False, "TA0006 Acces identifiants", "attaque identifiants   ", "T1110", GREEN, "elevee", "—"),
    (True,  "TA0007 Decouverte       ", "reconnaissance sur hote ", "T1087", AMBER, "moyenne", "1 (7j 1 · 30j 1)"),
    (False, "TA0008 Depl. lateral    ", "deplacement lateral     ", "T1021", GREEN, "elevee", "—"),
    (False, "TA0010 Exfiltration     ", "exfiltration            ", "T1041", RED, "critique", "—"),
    (False, "TA0040 Impact           ", "chiffrement de masse    ", "T1486", RED, "critique", "—"),
    (False, "TA0040 Impact           ", "inhibition restauration ", "T1490", RED, "critique", "—"),
]
term = ""
term += t(70, 150, PROMPT, "$ sentinel-scale chains --detections bus.jsonl --tenant corp", 12.5, "700")
term += t(70, 180, INK, "Couverture detection XDR (2 active(s) sur 9 · tenant corp)", 12.5, "700")
y = 208
for active, tac, motif, tech, sevc, sev, cnt in rows:
    mark = "●" if active else "○"
    markc = GREEN if active else DIM
    term += t(70, y, markc, mark, 12, "700")
    term += t(90, y, CYAN if active else SUB, tac, 11)
    term += t(305, y, INK if active else SUB, motif, 11)
    term += t(540, y, SUB, tech, 11)
    term += t(610, y, sevc, sev, 11, "700")
    term += t(700, y, INK if active else DIM, cnt, 11)
    y += 24

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="21" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Console Scale : couverture detection observee par tenant (sentinel-scale chains --detections)</text>
<text x="40" y="72" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">L'inventaire de capacite devient une carte de ce qui a REELLEMENT frappe le tenant : actif/inactif, total et ventilation 7/30 j. Memes semantiques que le portail.</text>

<rect x="40" y="96" width="1100" height="352" rx="8" fill="{TERM_BG}" stroke="{TERM_BD}"/>
<circle cx="62" cy="116" r="5" fill="#ff5f56"/><circle cx="80" cy="116" r="5" fill="#ffbd2e"/><circle cx="98" cy="116" r="5" fill="#27c93f"/>
<text x="560" y="120" fill="{SUB}" font-size="10" font-family="{MONO}" text-anchor="middle">sentinel-scale</text>
{term}
<text x="70" y="{y + 12}" fill="{VIOLET}" font-size="10.5" font-family="{MONO}" xml:space="preserve">● active  ○ inactive · cloisonne par tenant (corp) ; l'autre tenant est ecarte.</text>

<text x="40" y="488" fill="{INK}" font-size="12" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Honnete par construction</text>
<text x="40" y="510" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Une detection compte pour la chaine de sa technique PARENTE (sous-technique repliee) ; sans horodatage -&gt; au total mais dans aucune fenetre.</text>
<text x="40" y="530" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Ici l'evasion defensive (40 j) est active mais hors fenetres 7/30 j. Fonction pure, memes semantiques que buildChainCoverage. Scale 186 ; contrat CLI en CI. v4.38.86.</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "chains_coverage_cli.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
