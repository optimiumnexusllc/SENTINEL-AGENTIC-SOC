#!/usr/bin/env python3
"""Génère docs/screenshots/tsa.png : flux d'horodatage RFC 3161 du relevé
(empreinte -> TimeStampReq -> TSA -> jeton -> vérification). SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 480
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN = "#22D3EE", "#7C3AED", "#22C55E"


def box(x, y, w, h, title, lines, accent):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+18}" y="{y+30}" fill="{INK}" font-size="15" font-weight="700">{title}</text>'
    yy = y + 54
    for ln in lines:
        s += f'<text x="{x+18}" y="{yy}" fill="{SUB}" font-size="12.5">{ln}</text>'
        yy += 21
    return s


def arrow(x1, y, x2, label, color):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-12}" y2="{y}" stroke="{color}" stroke-width="2"/>'
            f'<path d="M {x2-12} {y-6} L {x2} {y} L {x2-12} {y+6} Z" fill="{color}"/>'
            f'<text x="{(x1+x2)//2}" y="{y-12}" fill="{SUB}" font-size="12" text-anchor="middle">{label}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="52" fill="{INK}" font-size="24" font-weight="700">Horodatage RFC 3161 du relevé de conformité</text>
<text x="40" y="80" fill="{CYAN}" font-size="14">Date d'émission probante · Vigie produit la requête standard, la TSA l'horodate · vérifié openssl</text>

{box(40, 120, 360, 170, "1 · Vigie", ["empreinte SHA-256 du releve", "-> TimeStampReq (DER, RFC 3161)", "GET /v1/compliance/report.tsq", "version 1 · sha256 · nonce · certReq"], CYAN)}
{box(490, 120, 360, 170, "2 · Autorite d'Horodatage", ["GET report.tsr : Vigie POSTe le .tsq", "la TSA signe {empreinte, heure}", "-> jeton .tsr ; 503 si non configuree", "(degradation honnete, pas de faux jeton)"], VIOLET)}
{box(940, 120, 300, 170, "3 · Archive + verif", ["releve.pdf + releve.tsr", "openssl ts -verify", "-> date attestee, infalsifiable"], GREEN)}

{arrow(400, 205, 490, ".tsq", CYAN)}
{arrow(850, 205, 940, ".tsr", VIOLET)}

<rect x="40" y="330" width="1200" height="90" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="362" fill="{INK}" font-size="15" font-weight="700">Preuve</text>
<text x="60" y="390" fill="{GREEN}" font-size="13">openssl ts -query -text : Version 1 · Hash Algorithm sha256 · Nonce · Certificate required: yes</text>
<text x="60" y="412" fill="{CYAN}" font-size="13">Aucune fausse TSA : Vigie produit les octets exacts a soumettre ; l'echange reste operationnel (RUNBOOK).</text>

<text x="40" y="462" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · compliance/tsa.ts</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "tsa.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
