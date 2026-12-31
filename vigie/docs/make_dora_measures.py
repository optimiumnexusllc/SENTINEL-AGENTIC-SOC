#!/usr/bin/env python3
"""docs/screenshots/dora_measures.png : couverture des exigences DORA de gestion du risque TIC
(chap. II) par les controles de la plateforme. Statut honnete, citation EUR-Lex. v4.38.43."""
import os
import cairosvg

W, H = 1180, 600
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


rows = [
    ("art. 8", "Identification (actifs, risques, dependances)", "Couvert", GREEN, "inventaire actifs, detecteur vulns, posture reseau"),
    ("art. 9", "Protection et prevention", "Partiel", AMBER, "RLS+RBAC, SOAR isolate_host (confinement)"),
    ("art. 10", "Detection (activites anormales, seuils)", "Couvert", GREEN, "detections ATT&CK, chaines XDR, seuils SOAR"),
    ("art. 11", "Reponse et reprise", "Partiel", AMBER, "playbooks SOAR, cycle de vie incidents"),
    ("art. 12", "Sauvegarde, restauration et reprise", "Partiel", AMBER, "detection inhibition restauration (T1490)"),
    ("art. 13", "Apprentissage et evolution", "Couvert", GREEN, "post-incident, persistance, tendance, CTI"),
    ("art. 17", "Gestion des incidents lies aux TIC", "Couvert", GREEN, "cycle de vie (SLA), alerte precoce, escalade"),
    ("art. 24", "Tests de resilience operationnelle", "Couvert", GREEN, "BAS/pentest, remediation des faiblesses"),
]
rr = ""
y = 194
for pt, title, stat, col, ctrl in rows:
    rr += f'<rect x="60" y="{y-18}" width="1060" height="42" rx="6" fill="#0b1220" stroke="{col}" stroke-width="1"/>'
    rr += f'<rect x="60" y="{y-18}" width="4" height="42" fill="{col}"/>'
    rr += t(80, y, CYAN, pt, 10.5, True, "700")
    rr += t(175, y, INK, title, 11, False, "600")
    rr += t(640, y, col, stat, 10, True, "700")
    rr += t(175, y+17, SUB, ctrl, 9.3, True)
    y += 44

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Conformite : exigences DORA de gestion du risque TIC (chap. II)", 21, False, "700")}
{t(40, 72, SUB, "Les exigences TIC pertinentes pour un SOC reliees au CONTROLE deterministe reellement livre. Pour les entites financieres. Meme schema honnete que NIS2.", 10.6)}

{box(48, 96, 1088, 54, CYAN)}
{t(70, 122, CYAN, "GET /compliance/dora-measures — 5 couverts, 3 partiels, sur 8", 14, False, "700")}
{t(70, 141, SUB, "Capacite produit (statique). Scelle & horodate dans le releve (preuve opposable), au cote de NIS2. Reserve admin/plateforme.", 10)}

{rr}

{box(48, 548, 1088, 44, VIOLET)}
{t(70, 572, INK, "Source : EUR-Lex (DORA, CELEX 32022R2554), verifie via Ansvar. Tracabilite technique — ni certification ni avis juridique. API 456, RLS 19, portail 220. v4.38.43.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "dora_measures.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
