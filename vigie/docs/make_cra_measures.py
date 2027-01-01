#!/usr/bin/env python3
"""docs/screenshots/cra_measures.png : couverture des exigences essentielles CRA (Annexe I)
par les controles d'ingenierie du produit. Statut honnete, citation EUR-Lex. v4.38.48."""
import os
import cairosvg

W, H = 1180, 660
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
    ("I.2(a)", "Sans vulnerabilite exploitable connue", "Partiel", AMBER, "gestion vulns (Trivy), VEX"),
    ("I.2(b)", "Configuration securisee par defaut", "Couvert", GREEN, "installeur durci, pare-feu, autolock, posture"),
    ("I.2(d)", "Protection contre l'acces non autorise", "Couvert", GREEN, "RLS+RBAC, OIDC, detection T1078/T1110, signalement"),
    ("I.2(f)", "Integrite des donnees + signalement", "Partiel", AMBER, "sceau SHA-256, horodatage, detection T1070"),
    ("I.2(j)", "Limitation de la surface d'attaque", "Couvert", GREEN, "posture surface admin, pare-feu UFW"),
    ("I.2(k)", "Reduction de l'impact d'un incident", "Partiel", AMBER, "confinement SOAR isolate_host"),
    ("I.2(l)", "Journalisation/supervision interne", "Couvert", GREEN, "SIEM + detection ATT&CK, journaux d'audit"),
    ("II.1", "Identification des vulns + SBOM", "Partiel", AMBER, "detecteur natif + Trivy (SBOM), VEX"),
    ("II.2", "Remediation sans delai (mises a jour)", "Couvert", GREEN, "SLA par bande, registre, recalcul"),
    ("II.3", "Tests et revues de securite reguliers", "Couvert", GREEN, "BAS/pentest, detection<->validation, audits CI"),
    ("II.5", "Divulgation coordonnee des vulns", "Hors perimetre", GREY, "processus organisationnel"),
]
rr = ""
y = 192
for ref, title, stat, col, ctrl in rows:
    rr += f'<rect x="60" y="{y-18}" width="1060" height="40" rx="6" fill="#0b1220" stroke="{col}" stroke-width="1"/>'
    rr += f'<rect x="60" y="{y-18}" width="4" height="40" fill="{col}"/>'
    rr += t(80, y, CYAN, ref, 10.5, True, "700")
    rr += t(175, y, INK, title, 11, False, "600")
    rr += t(610, y, col, stat, 10, True, "700")
    rr += t(175, y+15, SUB, ctrl, 9, True)
    y += 41

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Conformite : exigences essentielles CRA (Annexe I)", 21, False, "700")}
{t(40, 72, SUB, "Le CRA s'applique au PRODUIT lui-meme : chaque exigence essentielle reliee au controle d'ingenierie reellement livre. Statut honnete.", 10.6)}

{box(48, 96, 1088, 54, CYAN)}
{t(70, 122, CYAN, "GET /compliance/cra-measures — 6 couverts, 4 partiels, 1 hors perimetre, sur 11", 14, False, "700")}
{t(70, 141, SUB, "Partie I (proprietes du produit) + Partie II (traitement des vulnerabilites). Scelle & horodate dans le releve. Reserve admin/plateforme.", 10)}

{rr}

{box(48, 630, 1088, 22, VIOLET, BG)}
{t(48, 646, SUB, "Source : EUR-Lex (CRA, CELEX 32024R2847, Annexe I), verifie via Ansvar. Tracabilite technique — ni certification ni avis juridique. API 465. v4.38.48.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "cra_measures.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
