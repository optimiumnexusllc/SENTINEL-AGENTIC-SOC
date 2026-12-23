#!/usr/bin/env python3
"""Génère docs/screenshots/head.png : tête de chaîne scellée + horodatée —
GET /export-log/head renvoie le dernier entry_hash, scellé (HMAC) et horodaté
(RFC 3161), à ancrer périodiquement auprès d'un tiers de confiance. SVG -> PNG."""
import os
import cairosvg

W, H = 1240, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B"


def box(x, y, w, h, title, lines, accent, tc=None):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+16}" y="{y+26}" fill="{tc or INK}" font-size="14" font-weight="700">{title}</text>'
    yy = y + 48
    for ln in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{SUB}" font-size="11.5" font-family="monospace">{ln}</text>'
        yy += 19
    return s


def arrow(x1, y, x2, color):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-11}" y2="{y}" stroke="{color}" stroke-width="2"/>'
            f'<path d="M {x2-11} {y-6} L {x2} {y} L {x2-11} {y+6} Z" fill="{color}"/>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="22" font-weight="700">Tête de chaîne scellée + horodatée — ancrage externe</text>
<text x="40" y="72" fill="{CYAN}" font-size="13">GET /v1/platform/compliance/export-log/head · dernier entry_hash scellé (HMAC) et horodaté (RFC 3161)</text>

{box(40, 100, 360, 150, "1 · Tête du registre", ["head_hash = dernier entry_hash", "count = nb de maillons", "last_id = id du dernier export"], CYAN)}
{box(430, 100, 360, 150, "2 · Scellement + horodatage", ["seal = HMAC(head_hash, clé)", "timestampDigest(head_hash) -> .tsr", "timestamp_token (base64)", "dégradation honnête (null si absent)"], VIOLET)}
{box(820, 100, 380, 150, "3 · Ancrage externe (tiers)", ["l'auditeur archive (head_hash, .tsr)", "périodiquement", "la TSA atteste la tête à l'instant T", "-> ancre de confiance hors Vigie"], GREEN, GREEN)}

{arrow(400, 175, 430, CYAN)}
{arrow(790, 175, 820, VIOLET)}

<rect x="40" y="280" width="1160" height="150" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="308" fill="{INK}" font-size="14" font-weight="700">Pourquoi c'est infalsifiable</text>
<text x="60" y="336" fill="{SUB}" font-size="12.5">Le chaînage détecte déjà toute altération/insertion du journal. Mais un attaquant qui ré-écrirait TOUT le journal de</text>
<text x="60" y="356" fill="{SUB}" font-size="12.5">façon cohérente produirait une nouvelle tête valide. L'ancrage externe l'en empêche :</text>
<text x="60" y="382" fill="{GREEN}" font-size="12.5">la tête PASSÉE est attestée par la TSA (date + empreinte) — toute ré-écriture donne une tête différente, démasquée.</text>
<text x="60" y="408" fill="{AMBER}" font-size="12.5">Prouvé : e2e vérifie seal == HMAC(head_hash) et, contre une fausse TSA, un jeton RFC 3161 (base64) horodatant la tête.</text>

<text x="40" y="480" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · platform.service.exportLogHead() · db.exportLogHead() · compliance.timestampDigest()</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "head.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
