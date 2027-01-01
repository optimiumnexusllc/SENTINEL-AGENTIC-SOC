#!/usr/bin/env python3
"""docs/screenshots/detection_validation.png : boucle DETECTION <-> VALIDATION (BAS). Pour
chaque technique detectee, sentinel_atomic.detection_validation dit si un test Atomic Red Team
existe pour la prouver. Ratio honnete. DORA art. 24 / NIS2 art. 21(2)(f). v4.38.44."""
import os
import cairosvg

W, H = 1180, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def t(x, y, c, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{esc(s)}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Boucle detection <-> validation : « puis-je prouver ce que je detecte ? »", 21, False, "700")}
{t(40, 72, SUB, "Pour chaque technique que la plateforme DETECTE, y a-t-il un test Atomic Red Team pour la VALIDER ? Appariement tolerant aux sous-techniques.", 10.6)}
{t(40, 90, SUB, "Reponse deterministe a DORA art. 24 (tests de resilience) et NIS2 art. 21(2)(f) (evaluation de l'efficacite des mesures).", 10.6)}

{box(40, 112, 360, 150, CYAN)}
{t(60, 140, CYAN, "Catalogue de DETECTION", 12.5, False, "700")}
{t(60, 166, SUB, "sentinel_detections.rules()", 10, True)}
{t(60, 188, INK, "74 techniques ATT&CK", 12, True, "700")}
{t(60, 210, SUB, "ce que la plateforme sait voir", 10)}
{t(60, 238, SUB, "(14 tactiques, sous-techniques)", 10)}

{box(420, 112, 360, 150, VIOLET)}
{t(440, 140, VIOLET, "Catalogue d'EMULATION", 12.5, False, "700")}
{t(440, 166, SUB, "sentinel_atomic (Atomic Red Team, MIT)", 9.3, True)}
{t(440, 188, INK, "tests BAS par technique", 12, True, "700")}
{t(440, 210, SUB, "ce que la plateforme sait rejouer", 10)}
{t(440, 238, SUB, "(execution pilotee, confirmee, tracee)", 10)}

{box(800, 112, 340, 150, GREEN)}
{t(820, 140, GREEN, "VALIDATION", 12.5, False, "700")}
{t(820, 172, INK, "69 / 74 validees", 15, True, "700")}
{t(820, 196, GREEN, "ratio 0.93", 13, True, "700")}
{t(820, 224, SUB, "detections prouvables par un", 10)}
{t(820, 240, SUB, "test d'emulation existant", 10)}

{box(40, 286, 550, 150, AMBER)}
{t(60, 314, AMBER, "Detections NON prouvees (5) — pas de test BAS", 12, False, "700")}
{t(60, 340, SUB, "T1200 ajout materiel · T1213 depots d'info · T1496 detournement", 10, True)}
{t(60, 360, SUB, "T1589 collecte d'identite · T1595 scan actif", 10, True)}
{t(60, 392, SUB, "Angle mort de la VALIDATION : on detecte, mais on ne peut pas", 10)}
{t(60, 410, SUB, "le rejouer a l'identique pour le prouver. Honnete, non masque.", 10)}

{box(610, 286, 530, 150, RED)}
{t(630, 314, RED, "Emulations sans detection (2) — angle mort SIEM", 12, False, "700")}
{t(630, 340, SUB, "T1555 stockages de mots de passe · T1219 logiciel d'acces distant", 10, True)}
{t(630, 372, SUB, "Le BAS REVELE ce que le SIEM ne voit pas : des techniques", 10)}
{t(630, 390, SUB, "emulables sans regle de detection -> a couvrir en priorite", 10)}
{t(630, 408, SUB, "(boucle vertueuse detection <- BAS).", 10)}

{t(40, 474, INK, "Pur, stdlib, sans reseau — teste (7 cas).", 11, False, "700")}
{t(40, 496, SUB, "Chiffres illustratifs (dependent du catalogue Atomic Red Team installe). Ferme la boucle : on ne se contente plus de detecter, on PROUVE.", 10.3)}
{t(40, 516, SUB, "Non-regression : content 75 tests. v4.38.44.", 10.3)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "detection_validation.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
