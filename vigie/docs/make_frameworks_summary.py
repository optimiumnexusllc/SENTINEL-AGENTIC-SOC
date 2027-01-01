#!/usr/bin/env python3
"""docs/screenshots/frameworks_summary.png : synthese multi-cadres de conformite (NIS2 + DORA)
-- taux par cadre, total consolide, mesures partielles a combler en priorite. v4.38.47."""
import os
import cairosvg

W, H = 1180, 640
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, GREY, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#5b6b7a", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def t(x, y, c, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{esc(s)}</text>')


# (cadre, article, couverts, partiels, hors, total, pct)
frameworks = [
    ("NIS2", "art. 21(2)", 4, 5, 1, 10, 40),
    ("DORA", "chap. II", 5, 3, 0, 8, 63),
    ("CRA", "Annexe I", 6, 4, 1, 11, 55),
]
rows = ""
y = 210
for fw, art, cov, par, out, tot, pct in frameworks:
    rows += t(70, y, INK, fw, 14, False, "700")
    rows += t(70, y + 18, SUB, art, 9.5, True)
    rows += t(230, y, CYAN, f"{pct}% couvert", 13, True, "700")
    # barre
    bx, bw = 380, 420
    rows += f'<rect x="{bx}" y="{y-12}" width="{bw}" height="12" rx="6" fill="#0b1220" stroke="#24324a"/>'
    rows += f'<rect x="{bx}" y="{y-12}" width="{int(bw*pct/100)}" height="12" rx="6" fill="url(#g)"/>'
    rows += t(830, y, SUB, f"{cov} couv · {par} part · {out} hors / {tot}", 10.5, True)
    y += 58

# priorites (mesures partielles)
prios = [
    "NIS2 21(2)(a) Analyse des risques", "NIS2 21(2)(c) Continuite",
    "NIS2 21(2)(d) Chaine d'appro.", "NIS2 21(2)(h) Cryptographie",
    "NIS2 21(2)(j) MFA / comms", "DORA art. 9 Protection",
    "DORA art. 11 Reponse/reprise", "DORA art. 12 Sauvegarde",
    "CRA I.2(a) Sans vuln exploitable", "CRA I.2(f) Integrite",
    "CRA I.2(k) Reduction d'impact", "CRA II.1 SBOM / identification",
]
pr = ""
py = 456
rows_per_col = 4
for i, p in enumerate(prios):
    col_x = 70 + (i // rows_per_col) * 370
    row_y = py + (i % rows_per_col) * 24
    pr += t(col_x, row_y, SUB, f"- {p}", 9.8, True)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="{CYAN}"/><stop offset="1" stop-color="{GREEN}"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Conformite : synthese multi-cadres (vue d'ensemble)", 21, False, "700")}
{t(40, 72, SUB, "Une vue consolidee avant le detail : taux de couverture par cadre, total, et les mesures partielles a combler en priorite.", 10.6)}

{box(40, 96, 1100, 54, VIOLET)}
{t(62, 124, VIOLET, "GET /compliance/frameworks-summary", 13.5, True, "700")}
{t(430, 124, INK, "Global : 15 couverts · 12 partiels · 2 hors perimetre, sur 29 mesures (3 cadres)", 12, False, "700")}
{t(62, 142, SUB, "Capacite produit (statique), meme source que les couvertures detaillees. Reserve admin/plateforme.", 9.5)}

{box(40, 168, 1100, 202, "#24324a")}
{rows}

{box(40, 388, 1100, 172, AMBER)}
{t(62, 414, AMBER, "Feuille de route — mesures PARTIELLES a combler (chacune porte l'etape concrete -> couverte)", 12.5, False, "700")}
{pr}
{t(62, 548, GREEN, "Ex. NIS2 21(2)(h) -> chiffrement des donnees au repos au deploiement ; CRA II.1 -> etendre le SBOM a tout le perimetre.", 10, True)}

{t(40, 592, SUB, "Ni les couvertes ni les hors-perimetre : seules les partielles sont des priorites actionnables, chacune avec sa piste. Tracabilite technique.", 10)}
{t(40, 610, SUB, "Non-regression : API 465, RLS 19, portail 226. v4.38.51.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "frameworks_summary.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
