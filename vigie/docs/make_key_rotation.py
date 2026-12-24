#!/usr/bin/env python3
"""Génère docs/screenshots/key-rotation.png : versionnage de la clé de sceau —
key_id (empreinte) porté par la tête + sélection par trousseau côté auditeur. SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, title, lines, accent):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+16}" y="{y+26}" fill="{INK}" font-size="13" font-weight="700">{title}</text>'
    yy = y + 50
    for col, ln in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{col}" font-size="11.5" font-family="{MONO}">{ln}</text>'
        yy += 19
    return s


def arrow(x1, x2, y, label):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-10}" y2="{y}" stroke="{CYAN}" stroke-width="2"/>'
            f'<polygon points="{x2-10},{y-5} {x2},{y} {x2-10},{y+5}" fill="{CYAN}"/>'
            f'<text x="{(x1+x2)/2}" y="{y-10}" fill="{CYAN}" font-size="10" text-anchor="middle">{label}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">Versionnage de la clé de sceau — rotation sans casser la vérification</text>
<text x="40" y="70" fill="{CYAN}" font-size="13">key_id = sha256(clé)[0:16], auto-porté par le sceau · l'auditeur retrouve la bonne clé par empreinte, même après rotation</text>

{box(40, 100, 360, 160, "Vigie (émission)", [(SUB, "key_id = sha256(clé)[0:16]"), (GREEN, "head.json : seal + key_id"), (SUB, "aucune variable d'env dédiée"), (SUB, "n'expose pas la clé"), (SUB, "(pré-image SHA-256)")], GREEN)}
{arrow(400, 450, 180, "head.json")}
{box(450, 100, 360, 160, "Auditeur + trousseau", [(SUB, "keyring :"), (SUB, "  fpr_v1:ancienne-cle"), (GREEN, "  fpr_v2:cle-courante"), (SUB, "verify-anchor.sh \\"), (SUB, "  --keyring keyring.txt")], CYAN)}
{arrow(810, 860, 180, "match")}
{box(860, 100, 320, 160, "Sélection par empreinte", [(GREEN, "clé où fpr == key_id"), (GREEN, "HMAC == seal -> OK"), (RED, "clé forcée != key_id"), (RED, "  -> REJETÉE"), (SUB, "ancre ancienne toujours")], AMBER)}

<rect x="40" y="290" width="1140" height="150" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="60" y="318" fill="{INK}" font-size="14" font-weight="700">Preuve</text>
<text x="60" y="344" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ seal.spec : keyFingerprint stable, 16 hex, distincte par clé, nulle sans clé -> API 179</text>
<text x="60" y="366" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ e2e : head.key_id == empreinte de la clé · verify-anchor.sh --keyring sélectionne par key_id (smoke CI)</text>
<text x="60" y="388" fill="{SUB}" font-size="12">OpenAPI + types portail + VERIFY.md à jour. Dégradation honnête : clé forcée d'empreinte != key_id -> rejet.</text>
<text x="60" y="410" fill="{SUB}" font-size="12">Lève la dette de sécurité : une rotation de clé n'invalide plus les ancres passées.</text>

<text x="40" y="480" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · versionnage de la clé de sceau (key_id) · rotation vérifiable côté auditeur</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "key-rotation.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
