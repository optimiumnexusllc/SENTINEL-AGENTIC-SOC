#!/usr/bin/env python3
"""docs/screenshots/compliance_seal_nis2.png : le releve de conformite scelle embarque
desormais la couverture des mesures NIS2 (art. 21.2) ; empreinte + sceau HMAC + horodatage
RFC 3161 la couvrent -> preuve d'audit opposable. v4.38.42."""
import os
import cairosvg

W, H = 1180, 680
PAPER, INK, SUB, LINE = "#ffffff", "#15202b", "#5b6b7a", "#e1e8ef"
NAVY, GREEN, AMBER, GREY, RED = "#0B1F3A", "#1E8E4E", "#B5791A", "#8a97a3", "#B42318"
MONO = "DejaVu Sans Mono,monospace"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def t(x, y, c, s, size=12, weight="400", mono=False):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>'


# Mesures NIS2 (point, intitule court, statut, couleur)
measures = [
    ("a", "Analyse des risques / securite SI", "partiel", AMBER),
    ("b", "Gestion des incidents", "couvert", GREEN),
    ("c", "Continuite / sauvegarde / crise", "partiel", AMBER),
    ("d", "Chaine d'approvisionnement", "partiel", AMBER),
    ("e", "Acquisition/dev + vulnerabilites", "couvert", GREEN),
    ("f", "Evaluation de l'efficacite", "couvert", GREEN),
    ("g", "Hygiene de base et formation", "hors perimetre", GREY),
    ("h", "Cryptographie et chiffrement", "partiel", AMBER),
    ("i", "Controle d'acces, actifs", "couvert", GREEN),
    ("j", "MFA / comms securisees", "partiel", AMBER),
]
mm = ""
y = 250
for i, (pt, title, stat, col) in enumerate(measures):
    col_x = 70 if i < 5 else 600
    row_y = y + (i % 5) * 26
    mm += t(col_x, row_y, INK, f"21(2)({pt}) {title}", 10.5, "400", True)
    mm += t(col_x + 420, row_y, col, stat, 10, "700", True)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{PAPER}"/>
<rect x="0" y="0" width="{W}" height="6" fill="{NAVY}"/>
{t(56, 50, SUB, "OPTIMIUM NEXUS LLC · Vigie — Releve de conformite (scelle + horodate)", 12)}
{t(56, 92, INK, "Releve de conformite", 24, "700")}
{t(56, 118, SUB, "Profil declare : oui | entite essentielle=true. Obligations de signalement (art. 23) + couverture des mesures (art. 21.2).", 11)}

<rect x="56" y="140" width="1068" height="54" rx="6" fill="#f7fafc" stroke="{LINE}"/>
{t(72, 164, INK, "Regimes applicables (2)", 13, "700")}
{t(72, 184, SUB, "NIS2 art. 23 (signalement) · RGPD art. 33/34 — echeances citees EUR-Lex (24 h / 72 h / rapport final).", 10.5)}

<rect x="56" y="206" width="1068" height="178" rx="6" fill="#f7fafc" stroke="{LINE}"/>
{t(72, 230, INK, "Mesures de gestion des risques NIS2 (art. 21.2) — 4 couverts, 5 partiels, 1 hors perimetre, sur 10", 12.5, "700")}
{mm}
{t(72, 372, SUB, "Source : EUR-Lex (NIS2, CELEX 32022L2555, art_21). Tracabilite technique — ni certification ni avis juridique.", 10)}

<rect x="56" y="398" width="1068" height="150" rx="6" fill="#f7fafc" stroke="{LINE}"/>
{t(72, 422, INK, "Scellement", 13, "700")}
{t(72, 448, SUB, "Empreinte (sha256) : 7e9c…a1f0  — couvre profil + regimes + COUVERTURE NIS2 art. 21.2", 10.5, "400", True)}
{t(72, 470, SUB, "Sceau (hmac-sha256) : 3b82…9d14  — origine de cette instance Vigie", 10.5, "400", True)}
{t(72, 492, SUB, "Horodatage (RFC 3161) : jeton .tsr qualifie — date certaine de l'empreinte", 10.5, "400", True)}
{t(72, 520, GREEN, "Toute alteration de la couverture NIS2 casse l'empreinte -> le sceau et l'horodatage ne verifient plus.", 10.5, "700")}

{t(56, 584, INK, "Pourquoi c'est opposable", 12.5, "700")}
{t(56, 606, SUB, "La couverture des mesures NIS2 n'est plus seulement affichee : elle est SCELLEE et HORODATEE dans le releve, donc un auditeur (ANSSI)", 10.5)}
{t(56, 624, SUB, "verifie hors-ligne, a une date certaine, ce que la plateforme declarait couvrir — et detecte toute alteration. Meme source que l'endpoint", 10.5)}
{t(56, 642, SUB, "et la tuile portail (une verite). Non-regression : API 451 (seal +2), RLS 19, portail 219. v4.38.42.", 10.5)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "compliance_seal_nis2.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
