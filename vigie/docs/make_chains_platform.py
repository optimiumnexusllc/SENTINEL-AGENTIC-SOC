#!/usr/bin/env python3
"""docs/screenshots/chains_platform.png : `sentinel-scale chains --from-bus --all-tenants`
agrege la couverture observee sur TOUS les tenants du bus (topics detections.*) -- vue
plateforme pour l'operateur MSSP. Agregation honnete, DLQ ignorees, tenants listes."""
import os
import cairosvg

W, H = 1200, 540
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED, DIM = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171", "#5b6b7d"
TERM_BG, TERM_BD = "#0a0f1a", "#1d2b3a"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}" text-anchor="{anchor}">{s}</text>'


rows = [
    (True,  "TA0007 Decouverte       ", "reconnaissance sur hote ", "T1087", AMBER, "moyenne", "3 (7j 2 · 30j 3)"),
    (True,  "TA0005 Evasion defensive", "alteration des defenses ", "T1562", GREEN, "elevee", "1 (7j 1 · 30j 1)"),
    (True,  "TA0010 Exfiltration     ", "exfiltration            ", "T1041", RED, "critique", "2 (7j 1 · 30j 2)"),
    (False, "TA0040 Impact           ", "chiffrement de masse    ", "T1486", RED, "critique", "—"),
]
term = ""
term += t(70, 298, "#7ee787", "$ sentinel-scale chains --from-bus --all-tenants", 12, True, "700")
term += t(70, 324, INK, "Couverture detection XDR (plateforme) (3 active(s) sur 9 · 3 tenant(s))", 11.5, True, "700")
y = 350
for active, tac, motif, tech, sevc, sev, cnt in rows:
    mark = "●" if active else "○"
    term += t(70, y, GREEN if active else DIM, mark, 12, True, "700")
    term += t(90, y, CYAN if active else SUB, tac, 10.5, True)
    term += t(300, y, INK if active else SUB, motif, 10.5, True)
    term += t(520, y, SUB, tech, 10.5, True)
    term += t(590, y, sevc, sev, 10.5, True, "700")
    term += t(690, y, INK if active else DIM, cnt, 10.5, True)
    y += 22
term += t(70, y + 6, SUB, "... (5 autres chaines inactives)", 10, True)
term += t(70, y + 30, VIOLET, "Source : agrege sur tout le bus : 6 detection(s) de 3 tenant(s) (acme, corp, globex).", 10.2, True, "700")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Console Scale : couverture detection PLATEFORME, tous tenants (--all-tenants)", 21, False, "700")}
{t(40, 72, SUB, "Vue operateur MSSP : une seule commande agrege la couverture observee sur tous les topics detections.* du bus. La posture globale en un coup d'oeil.", 11.5)}

<!-- tenant topics -->
{box(48, 104, 160, 150, CYAN)}
{t(68, 130, CYAN, "detections.acme", 11.5, True, "700")}
{t(68, 152, SUB, "T1041 exfiltration", 10, True)}
{box(220, 104, 160, 150, CYAN)}
{t(240, 130, CYAN, "detections.corp", 11.5, True, "700")}
{t(240, 152, SUB, "T1087 x3 discovery", 10, True)}
{box(392, 104, 160, 150, CYAN)}
{t(412, 130, CYAN, "detections.globex", 11.5, True, "700")}
{t(412, 152, SUB, "T1562 evasion", 10, True)}
{t(68, 196, SUB, "DLQ ignorees", 10, True)}
{t(68, 214, SUB, "(detections.*.dlq)", 10, True)}
{t(240, 196, DIM, "cloisonnement", 10, True)}
{t(240, 214, DIM, "par tenant conserve", 10, True)}

{t(566, 178, SUB, "&#8594;", 24, False, "700")}

{box(610, 104, 542, 150, GREEN)}
{t(632, 130, GREEN, "Agregation plateforme", 12.5, False, "700")}
{t(632, 156, INK, "bus.topics() -> detections.* (hors DLQ)", 10.3, True)}
{t(632, 176, SUB, "lit chaque topic, applique coverage()", 10.3, True)}
{t(632, 194, SUB, "(meme regle que le portail), somme par chaine", 10.3, True)}
{t(632, 220, VIOLET, "tenants et total exposes (transparence)", 10.3, True, "700")}
{t(632, 238, SUB, "bus vide -> zero, rien masque (honnetete)", 10.3, True)}

<!-- terminal -->
<rect x="40" y="246" width="1112" height="210" rx="8" fill="{TERM_BG}" stroke="{TERM_BD}"/>
<circle cx="62" cy="266" r="5" fill="#ff5f56"/><circle cx="80" cy="266" r="5" fill="#ffbd2e"/><circle cx="98" cy="266" r="5" fill="#27c93f"/>
<text x="596" y="270" fill="{SUB}" font-size="10" font-family="{MONO}" text-anchor="middle">sentinel-scale</text>
{term}

{box(40, 472, 1112, 44, VIOLET)}
{t(64, 499, SUB, "--all-tenants exige --from-bus et exclut --tenant. Agregation cross-tenant clairement etiquetee. Smoke-test en CI. Scale 199 (+6). v4.38.89.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "chains_platform.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
