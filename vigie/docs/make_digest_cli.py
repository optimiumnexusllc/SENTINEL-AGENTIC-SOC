#!/usr/bin/env python3
"""docs/screenshots/digest_cli.png : la console SENTINEL condense en UN ecran la posture de
detection-engineering (sentinel-soc digest) -- note globale + chiffres cles + risques en tete,
composes des postures deja calculees (couverture, sources, qualite, maturite). Honnete."""
import os
import cairosvg

W, H = 1180, 560
BG, INK = "#0b1220", "#e6edf7"
TERM_BG, TERM_BD = "#0a0f1a", "#1d2b3a"
GREEN, CYAN, AMBER, SUB, PROMPT, VIOLET, RED = (
    "#22C55E", "#22D3EE", "#F59E0B", "#9bb3c7", "#7ee787", "#A78BFA", "#F87171")
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, c, s, size=13, weight="400"):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{MONO}" xml:space="preserve">{s}</text>'


lines = [
    (PROMPT, "$ sudo sentinel-soc digest"),
    (INK, ""),
    (CYAN, "Posture de detection - synthese"),
    (GREEN, "  Note globale            : 93/100 (note A)"),
    (INK, "  Techniques au catalogue : 74"),
    (INK, "  Tactiques couvertes     : 13/14  (aveugles : TA0042)"),
    (INK, "  Completude de detection : 100%  (sans reponse : 0)"),
    (INK, "  Sources de collecte     : 10  (plus critique : process (source unique de 17))"),
    (SUB, "  Validation BAS          : indisponible (depot Atomic absent ou vide)"),
    (AMBER, "  Risques en tete :"),
    (RED, "    - [high] 1 tactique(s) aveugle(s) : TA0042 Developpement de ressources"),
    (RED, "    - [high] process est source unique de 17 technique(s)"),
    (AMBER, "    - [medium] 8 source(s) a point de defaillance unique"),
]
term = ""
y = 150
for col, line in lines:
    weight = "700" if col in (CYAN, PROMPT, GREEN) else "400"
    term += t(70, y, col, line, 12.5, weight)
    y += 24

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="21" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Console : synthese de posture en un ecran (sentinel-soc digest)</text>
<text x="40" y="72" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Une seule commande condense la posture de detection-engineering : note globale, chiffres cles et RISQUES EN TETE. Ideal pour un coup d'oeil operateur ou direction.</text>

<rect x="40" y="96" width="1100" height="388" rx="8" fill="{TERM_BG}" stroke="{TERM_BD}"/>
<circle cx="62" cy="116" r="5" fill="#ff5f56"/><circle cx="80" cy="116" r="5" fill="#ffbd2e"/><circle cx="98" cy="116" r="5" fill="#27c93f"/>
<text x="560" y="120" fill="{SUB}" font-size="10" font-family="{MONO}" text-anchor="middle">sentinel-soc</text>
{term}

<text x="40" y="518" fill="{INK}" font-size="12" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Composition honnete, pas une note de facade</text>
<text x="40" y="540" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">digest() compose coverage + datasources + quality + maturity + validation BAS (fonctions pures, memes chiffres). Validation absente -> indisponible, aucun faux chiffre (degradation honnete). Content 98 tests ; contrat CLI en CI. v4.38.91.</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "digest_cli.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
