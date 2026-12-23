#!/usr/bin/env python3
"""Génère docs/screenshots/chain.png : registre chaîné des exports —
chaque ligne inclut le hash de la précédente ; /export-log/verify recalcule la
chaîne et détecte toute altération, insertion ou omission. SVG -> PNG."""
import os
import cairosvg

W, H = 1240, 520
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER, RED = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B", "#EF4444"


def block(x, y, label, prev, entry, color):
    s = f'<rect x="{x}" y="{y}" width="230" height="110" rx="12" fill="{PANEL}" stroke="{color}"/>'
    s += f'<text x="{x+16}" y="{y+26}" fill="{INK}" font-size="13" font-weight="700">{label}</text>'
    s += f'<text x="{x+16}" y="{y+52}" fill="{SUB}" font-size="11" font-family="monospace">prev_hash: {prev}</text>'
    s += f'<text x="{x+16}" y="{y+72}" fill="{SUB}" font-size="11" font-family="monospace">contenu: actor, index,…</text>'
    s += f'<text x="{x+16}" y="{y+94}" fill="{color}" font-size="11" font-family="monospace">entry_hash: {entry}</text>'
    return s


def link(x1, y, x2):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-11}" y2="{y}" stroke="{CYAN}" stroke-width="2"/>'
            f'<path d="M {x2-11} {y-6} L {x2} {y} L {x2-11} {y+6} Z" fill="{CYAN}"/>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="22" font-weight="700">Registre chaîné des exports — piste d'audit infalsifiable</text>
<text x="40" y="72" fill="{CYAN}" font-size="13">export_log : chaque ligne inclut le hash de la précédente · GET /v1/platform/compliance/export-log/verify</text>

{block(40, 100, "Genèse (id 1)", "null", "a1b2…", GREEN)}
{link(270, 155, 320)}
{block(320, 100, "Export (id 2)", "a1b2…", "c3d4…", GREEN)}
{link(550, 155, 600)}
{block(600, 100, "Export (id 3)", "c3d4…", "e5f6…", GREEN)}
{link(830, 155, 880)}
{block(880, 100, "Export (id 4)", "e5f6…", "7890…", GREEN)}

<text x="40" y="256" fill="{INK}" font-size="14" font-weight="700">entry_hash = sha256( prev_hash || contenu canonique de la ligne )</text>

<rect x="40" y="280" width="1160" height="150" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="308" fill="{INK}" font-size="14" font-weight="700">/export-log/verify recalcule la chaîne</text>
<text x="60" y="336" fill="{GREEN}" font-size="12.5">• Chaîne intègre -> {{ "ok": true, "checked": N, "total": N }}</text>
<text x="60" y="360" fill="{RED}" font-size="12.5">• Contenu altéré -> empreinte de ligne invalide ; ligne injectée / omise -> « chaînage rompu » (broken_at = id)</text>
<text x="60" y="384" fill="{AMBER}" font-size="12.5">• Append-only (droits) + chaînage (crypto) : la piste d'audit est VÉRIFIABLE, pas seulement protégée.</text>
<text x="60" y="410" fill="{CYAN}" font-size="12.5">Prouvé : e2e injecte une ligne hors chaîne via SQL direct -> verify détecte « chaînage rompu ». Ajout sérialisé (verrou).</text>

<text x="40" y="480" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · db.exportEntryHash() · platform/export-chain.verifyChain() · packages/db export_log</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "chain.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
