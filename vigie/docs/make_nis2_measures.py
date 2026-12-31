#!/usr/bin/env python3
"""docs/screenshots/nis2_measures.png : couverture des mesures de gestion des risques NIS2
(art. 21.2) par les controles de la plateforme. Statut honnete, citation EUR-Lex. v4.38.41."""
import os
import cairosvg

W, H = 1180, 700
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, GREY, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#5b6b7a", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>'


# (point, intitule court, statut, couleur, controle principal)
rows = [
    ("a", "Analyse des risques et securite des SI", "Partiel", AMBER, "scorecard A->F, posture, couverture ATT&CK"),
    ("b", "Gestion des incidents", "Couvert", GREEN, "cycle de vie (SLA), detections, playbooks SOAR"),
    ("c", "Continuite / sauvegarde / crise", "Partiel", AMBER, "detection inhibition restauration (T1490)"),
    ("d", "Securite chaine d'approvisionnement", "Partiel", AMBER, "veille CTI, gestion vulns composants (VEX)"),
    ("e", "Acquisition/dev/maintenance + vulns", "Couvert", GREEN, "gestion vulns (SLA, registre), VEX"),
    ("f", "Evaluation de l'efficacite des mesures", "Couvert", GREEN, "tendance note, rapports scelles, BAS/pentest"),
    ("g", "Hygiene de base et formation", "Hors perimetre", GREY, "mesure organisationnelle"),
    ("h", "Cryptographie et chiffrement", "Partiel", AMBER, "sceau SHA-256, horodatage RFC3161, OpenBao"),
    ("i", "Securite RH, controle d'acces, actifs", "Couvert", GREEN, "RLS+RBAC, inventaire actifs, posture reseau"),
    ("j", "MFA / auth continue, comms securisees", "Partiel", AMBER, "SOAR enforce_mfa, auth OIDC"),
]
rr = ""
y = 192
for pt, title, stat, col, ctrl in rows:
    rr += f'<rect x="60" y="{y-18}" width="1060" height="42" rx="6" fill="#0b1220" stroke="{col}" stroke-width="1"/>'
    rr += f'<rect x="60" y="{y-18}" width="4" height="42" fill="{col}"/>'
    rr += t(80, y, CYAN, f"21(2)({pt})", 10.5, True, "700")
    rr += t(180, y, INK, title, 11, False, "600")
    rr += t(620, y, col, stat, 10, True, "700")
    rr += t(180, y+17, SUB, ctrl, 9.3, True)
    y += 44

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Conformite : mesures de gestion des risques NIS2 (art. 21.2)", 21, False, "700")}
{t(40, 72, SUB, "Chacune des 10 mesures exigees reliee au CONTROLE technique deterministe reellement livre. Statut honnete : une mesure organisationnelle est marquee hors perimetre, pas revendiquee.", 10.6)}

{box(48, 96, 1088, 54, CYAN)}
{t(70, 122, CYAN, "GET /compliance/nis2-measures — 4 couverts, 5 partiels, 1 hors perimetre, sur 10", 14, False, "700")}
{t(70, 141, SUB, "Capacite produit (statique, aucune donnee tenant). Distinct de la matrice des obligations de signalement (art. 23). Reserve admin/plateforme.", 10)}

{rr}

{box(48, 636, 1088, 52, VIOLET)}
{t(70, 660, INK, "Source : EUR-Lex (NIS2, CELEX 32022L2555, art_21), verifie via Ansvar. Tracabilite technique — ni certification ni avis juridique.", 10.5)}
{t(70, 679, SUB, "Non-regression : API 449 (4 unit + 2 e2e), RLS 19, portail 219. v4.38.41.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "nis2_measures.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
