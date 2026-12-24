#!/usr/bin/env python3
"""Génère docs/screenshots/rotation-procedure.png : procédure de rotation de clé
exploitable — build-keyring.sh fabrique le trousseau (courante + anciennes). SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 470
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER = "#22D3EE", "#22C55E", "#F59E0B"
MONO = "DejaVu Sans Mono,monospace"


def step(x, y, w, h, n, title, lines, accent):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<circle cx="{x+26}" cy="{y+28}" r="14" fill="{accent}"/>'
    s += f'<text x="{x+26}" y="{y+33}" fill="#06101d" font-size="15" font-weight="700" text-anchor="middle">{n}</text>'
    s += f'<text x="{x+50}" y="{y+33}" fill="{INK}" font-size="13" font-weight="700">{title}</text>'
    yy = y + 58
    for col, ln in lines:
        s += f'<text x="{x+18}" y="{yy}" fill="{col}" font-size="11" font-family="{MONO}">{ln}</text>'
        yy += 18
    return s


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="44" fill="{INK}" font-size="22" font-weight="700">Rotation de la clé de sceau — exploitable, sans casser l'auditabilité</text>
<text x="40" y="70" fill="{CYAN}" font-size="13">On conserve l'ancienne clé, on rebâtit le trousseau ; les auditeurs vérifient avant/après rotation via --keyring</text>

{step(40, 96, 365, 180, "1", "Nouveau secret (coffre)", [(SUB, "OpenBao : COMPLIANCE_SIGNING_KEY"), (GREEN, "= nouvelle clé"), (AMBER, "CONSERVER l'ancienne valeur"), (SUB, "(versions OpenBao / .../previous)"), (SUB, "nouveaux sceaux -> nouveau key_id"), (SUB, "automatiquement (aucun code)")], GREEN)}
{step(420, 96, 380, 180, "2", "build-keyring.sh", [(SUB, "bash build-keyring.sh \\"), (SUB, "  --key $CLE_COURANTE \\"), (SUB, "  --keys-file old-keys.txt \\"), (GREEN, "  > keyring.txt"), (SUB, "lignes « key_id:clé », dédoublonnées"), (AMBER, "chmod 600 (contient les clés)")], CYAN)}
{step(815, 96, 365, 180, "3", "Auditeurs", [(SUB, "verify-anchor.sh --keyring ..."), (SUB, "verify-archive.sh --keyring ..."), (SUB, "verify-archive-batch.sh --keyring"), (GREEN, "clé choisie PAR key_id"), (GREEN, "avant ET après rotation"), (SUB, "ne jamais committer keyring.txt")], AMBER)}

<rect x="40" y="296" width="1140" height="120" rx="12" fill="#06101d" stroke="{GREEN}"/>
<text x="60" y="324" fill="{INK}" font-size="14" font-weight="700">Preuve</text>
<text x="60" y="350" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ test-build-keyring.sh : 4/4 (empreinte, args+fichier, dédoublonnage, ancre ancienne vérifiée via trousseau)</text>
<text x="60" y="372" fill="{GREEN}" font-size="12" font-family="{MONO}">✓ shellcheck propre · smoke CI · RUNBOOK §13</text>
<text x="60" y="394" fill="{SUB}" font-size="12">La rotation devient une opération documentée et outillée, pas un risque pour la piste d'audit.</text>

<text x="40" y="450" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · rotation de clé outillée (build-keyring.sh) · trousseau d'audit multi-clés</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "rotation-procedure.png")
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, output_width=W, output_height=H)
print("écrit", out, "ok")
