#!/usr/bin/env python3
"""Génère docs/screenshots/portal.png : capture stylisée du portail Vigie,
fidèle aux routes et libellés réels (apps/portal). Rendu SVG -> PNG (cairosvg).
Régénérable à chaque évolution du portail."""
import os
import cairosvg

W, H = 1280, 760
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER, RED = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B", "#EF4444"
NAV = ["Vulnérabilités", "Incidents", "Réponse", "Administration", "Onboarding", "Facturation"]


def esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def rows():
    data = [
        ("base", "1", "100,00 €", "100,00 €"),
        ("incidents", "2", "5,00 €", "10,00 €"),
        ("agents", "2", "2,00 €", "4,00 €"),
        ("vulnerabilities", "3", "0,50 €", "1,50 €"),
    ]
    out = []
    y = 452
    for metric, qty, pu, amount in data:
        out.append(
            f'<text x="300" y="{y}" fill="{INK}" font-size="15">{metric}</text>'
            f'<text x="560" y="{y}" fill="{SUB}" font-size="15">{qty}</text>'
            f'<text x="680" y="{y}" fill="{SUB}" font-size="15">{pu}</text>'
            f'<text x="840" y="{y}" fill="{INK}" font-size="15" text-anchor="end">{amount}</text>'
        )
        y += 34
    return "".join(out)


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<!-- barre latérale -->
<rect x="0" y="0" width="240" height="{H}" fill="{PANEL}"/>
<text x="28" y="54" fill="{INK}" font-size="24" font-weight="700">Vigie</text>
<text x="28" y="76" fill="{CYAN}" font-size="12" letter-spacing="1">SOC‑AS‑A‑SERVICE</text>
'''
y = 130
for i, item in enumerate(NAV):
    active = item == "Facturation"
    if active:
        svg += f'<rect x="12" y="{y-22}" width="216" height="36" rx="8" fill="{VIOLET}" opacity="0.22"/>'
        svg += f'<rect x="12" y="{y-22}" width="4" height="36" rx="2" fill="{VIOLET}"/>'
    color = INK if active else SUB
    svg += f'<text x="32" y="{y}" fill="{color}" font-size="15" font-weight="{700 if active else 400}">{esc(item)}</text>'
    y += 48

# en-tête
svg += f'''
<text x="300" y="58" fill="{INK}" font-size="26" font-weight="700">Facturation à l’usage</text>
<rect x="980" y="36" width="270" height="34" rx="8" fill="{PANEL}" stroke="#223049"/>
<text x="998" y="58" fill="{SUB}" font-size="14">Période : </text>
<text x="1070" y="58" fill="{INK}" font-size="14" font-weight="600">2026‑06 ▾</text>

<!-- bandeau tenant -->
<rect x="300" y="86" width="950" height="46" rx="10" fill="{PANEL}" stroke="#223049"/>
<circle cx="326" cy="109" r="5" fill="{GREEN}"/>
<text x="344" y="114" fill="{INK}" font-size="14">Tenant <tspan font-weight="700">acme</tspan> — fenêtre du 1 juin au 1 juil. 2026 · relevé déterministe</text>

<!-- carte quantités -->
<rect x="300" y="150" width="455" height="210" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="326" y="184" fill="{SUB}" font-size="13" letter-spacing="1">QUANTITÉS MESURÉES</text>
<text x="326" y="236" fill="{INK}" font-size="40" font-weight="800">2</text><text x="326" y="258" fill="{SUB}" font-size="13">incidents</text>
<text x="470" y="236" fill="{INK}" font-size="40" font-weight="800">2</text><text x="470" y="258" fill="{SUB}" font-size="13">agents</text>
<text x="610" y="236" fill="{INK}" font-size="40" font-weight="800">3</text><text x="610" y="258" fill="{SUB}" font-size="13">vulnérabilités</text>
<text x="326" y="326" fill="{GREEN}" font-size="13">● exactement‑une‑fois · redélivrances dédoublonnées</text>

<!-- carte total -->
<rect x="775" y="150" width="475" height="210" rx="12" fill="{PANEL}" stroke="{VIOLET}"/>
<text x="801" y="184" fill="{SUB}" font-size="13" letter-spacing="1">TOTAL DU MOIS (EUR)</text>
<text x="801" y="250" fill="{INK}" font-size="52" font-weight="800">115,50 €</text>
<text x="801" y="300" fill="{SUB}" font-size="13">base 100,00 € · usage 15,50 €</text>
<text x="801" y="326" fill="{CYAN}" font-size="13">grille posée par la plateforme · centimes entiers</text>

<!-- tableau facturation -->
<rect x="275" y="392" width="975" height="230" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="300" y="420" fill="{INK}" font-size="16" font-weight="700">Facturation</text>
<line x1="300" y1="432" x2="1225" y2="432" stroke="#223049"/>
<text x="300" y="434" fill="{SUB}" font-size="12" opacity="0"></text>
<text x="560" y="420" fill="{SUB}" font-size="12">QTÉ</text>
<text x="680" y="420" fill="{SUB}" font-size="12">P.U.</text>
<text x="840" y="420" fill="{SUB}" font-size="12" text-anchor="end">MONTANT</text>
{rows()}
<line x1="300" y1="598" x2="1225" y2="598" stroke="#223049"/>
<text x="300" y="620" fill="{INK}" font-size="15" font-weight="700">Total</text>
<text x="840" y="620" fill="{INK}" font-size="16" font-weight="800" text-anchor="end">115,50 €</text>

<!-- pied -->
<text x="300" y="676" fill="{SUB}" font-size="12">Multi‑tenant · PostgreSQL + RLS · OIDC/Keycloak · OTel · HA actif/actif · ingestion idempotente</text>
<text x="300" y="700" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie, édition enterprise</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "portal.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
