#!/usr/bin/env python3
"""docs/screenshots/healthcheck_lock.png : correctif du healthcheck -- plateforme verrouillee,
le frontal TLS sert VOLONTAIREMENT 503 (page de verrouillage) ; ce n'est plus un faux echec."""
import os
import cairosvg

W, H = 1180, 430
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
{t(40, 46, INK, "Healthcheck conscient du verrouillage : fin d'un faux echec", 22, False, "700")}
{t(40, 72, SUB, "Plateforme verrouillee, le frontal nginx sert VOLONTAIREMENT un 503 (page de verrouillage) sur les routes applicatives.", 12)}
{t(40, 92, SUB, "L'ancien controle exigeait 200/302 et lisait ce 503 comme une panne du frontal -- un faux echec a l'installation.", 12)}

{box(40, 118, 540, 150, RED)}
{t(64, 146, RED, "AVANT", 13, False, "700")}
{t(64, 174, SUB, "healthcheck (plateforme VERROUILLEE) :", 11, True)}
{t(64, 198, RED, "\u2718 console via frontal TLS", 12.5, True, "700")}
{t(64, 222, SUB, "curl /app/login -> 503  (attendu 200/302)", 10.5, True)}
{t(64, 248, SUB, "1 controle en echec -- alarme injustifiee", 10.5, True)}

{box(600, 118, 540, 150, GREEN)}
{t(624, 146, GREEN, "APRES", 13, False, "700")}
{t(624, 174, SUB, "sonde _console_tls_ok (consciente du lock) :", 11, True)}
{t(624, 198, GREEN, "\u2714 console via frontal TLS (verrouillee)", 12.5, True, "700")}
{t(624, 222, SUB, "verrouillee : 503 attendu = page servie -> OK", 10.5, True)}
{t(624, 248, SUB, "deverrouillee : 200/302 toujours exige", 10.5, True)}

{box(40, 286, 1100, 118, VIOLET)}
{t(64, 314, INK, "Honnete des deux cotes", 13.5, False, "700")}
{t(64, 340, SUB, "• Verrouillee : 503 (page de verrouillage) -> succes ; 200 -> ECHEC (le verrouillage ne serait pas applique).", 11)}
{t(64, 360, SUB, "• Deverrouillee : 200/302 -> succes ; 503 ou timeout -> echec honnete (console reellement injoignable).", 11)}
{t(64, 380, SUB, "• Fonction nommee _console_tls_ok (source unique) + test de non-regression tests/test_healthcheck_lock.sh : 7 cas. v4.38.11.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "healthcheck_lock.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
