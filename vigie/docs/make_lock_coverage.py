#!/usr/bin/env python3
"""docs/screenshots/lock_coverage.png : le verrou du frontal couvre TOUTES les routes backend.
Correctif : le repli favicons @osd proxifiait vers le backend sans garde (contournement etroit)."""
import os
import cairosvg

W, H = 1180, 440
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


routes = [
    ("/ (SIEM/app)", True), ("/console/", True), ("/copilot/", True),
    ("@osd (repli favicons)", True),
]
rr = ""
y = 168
for name, guarded in routes:
    rr += t(70, y, INK, name, 12, True)
    rr += t(360, y, GREEN, "\u2714 503 si verrouille", 11, True, "700")
    y += 30

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Verrou du frontal : aucune route backend laissee ouverte", 22, False, "700")}
{t(40, 72, SUB, "Plateforme verrouillee, le frontal doit renvoyer 503 (page de verrouillage) sur TOUTE route atteignant un backend.", 12)}

{box(48, 128, 560, 170, GREEN)}
{t(70, 152, GREEN, "Routes proxy -&gt; backend (toutes gardees)", 12, False, "700")}
{rr}

{box(624, 128, 512, 170, RED)}
{t(646, 152, RED, "Le gap corrige", 12, False, "700")}
{t(646, 180, SUB, "Le repli try_files des favicons renvoyait vers", 10.5, True)}
{t(646, 198, SUB, "la named location @osd, qui proxifiait le backend", 10.5, True)}
{t(646, 216, SUB, "OSD (:5601) SANS la garde de verrouillage.", 10.5, True)}
{t(646, 240, SUB, "Verrouille, /ui/favicons/&lt;non-fichier&gt; atteignait", 10.5, True)}
{t(646, 258, SUB, "le backend : contournement etroit mais reel.", 10.5, True)}
{t(646, 282, GREEN, "-&gt; garde ajoutee a @osd (meme 503).", 11, True, "700")}

{box(40, 316, 1096, 92, VIOLET)}
{t(64, 344, INK, "Garde par invariant, pas par cas", 13.5, False, "700")}
{t(64, 370, SUB, "• Test de non-regression tests/test_lock_coverage.sh : TOUT bloc location qui proxifie un backend DOIT porter la garde LOCK_FLAG.", 11)}
{t(64, 390, SUB, "• Verifie sur la vraie conf nginx extraite de l'installateur (4 proxys = 4 gardes). Correctif de securite. v4.38.12.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "lock_coverage.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
