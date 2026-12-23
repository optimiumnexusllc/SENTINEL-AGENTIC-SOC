#!/usr/bin/env python3
"""Génère docs/screenshots/anchor.png : vérificateur d'ancre autonome —
verify-anchor.sh (openssl seul) confirme le sceau HMAC d'une tête de chaîne
ancrée et valide son horodatage RFC 3161, sans Vigie. SVG -> PNG."""
import os
import cairosvg

W, H = 1220, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444"


def box(x, y, w, h, title, lines, accent, tc=None):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+16}" y="{y+26}" fill="{tc or INK}" font-size="14" font-weight="700">{title}</text>'
    yy = y + 48
    for ln in lines:
        s += f'<text x="{x+16}" y="{yy}" fill="{SUB}" font-size="11.5" font-family="monospace">{ln}</text>'
        yy += 19
    return s


def check(x, y, label, color):
    return (f'<circle cx="{x+8}" cy="{y-4}" r="7" fill="none" stroke="{color}" stroke-width="2"/>'
            f'<text x="{x+24}" y="{y}" fill="{INK}" font-size="13">{label}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="22" font-weight="700">Vérificateur d'ancre autonome — openssl seul, sans Vigie</text>
<text x="40" y="72" fill="{CYAN}" font-size="13">verify-anchor.sh head.json --key &lt;cle&gt; --ca &lt;tsa-ca.pem&gt; · confirme une ancre PASSÉE de la tête de chaîne</text>

{box(40, 100, 360, 160, "Entrée : head.json", ["sauvegarde de /export-log/head :", "{ head_hash, seal,", "  timestamp_token (base64), … }", "ancrée chez un tiers à l'instant T"], CYAN)}

<rect x="440" y="100" width="740" height="160" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="458" y="128" fill="{INK}" font-size="14" font-weight="700">Contrôles (openssl)</text>
{check(458, 162, "head_hash présent", GREEN)}
{check(458, 192, "HMAC-SHA256(head_hash, clé) == seal  (tête authentique, si --key)", GREEN)}
{check(458, 222, "openssl ts -verify -digest head_hash -in token.tsr  (date, si --ca)", GREEN)}
{check(458, 252, "jeton décodé du champ base64, ou passé via --tsr", GREEN)}

<rect x="40" y="288" width="1140" height="120" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="316" fill="{INK}" font-size="14" font-weight="700">Verdict</text>
<text x="60" y="344" fill="{GREEN}" font-size="12.5">Tête cohérente -> code 0 : « ANCRE VÉRIFIÉE ». Une ré-écriture du journal donnerait une tête != ancre -> démasquée.</text>
<text x="60" y="366" fill="{RED}" font-size="12.5">Sceau faux ou head_hash altéré -> code != 0 : « ANCRE REJETÉE ». Prouvé de bout en bout + smoke CI.</text>
<text x="60" y="390" fill="{AMBER}" font-size="12.5">Complète le vérificateur d'archive : l'auditeur valide archives ET ancres du registre, openssl seul.</text>

<text x="40" y="460" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · scripts/verify-anchor.sh · complément de verify-archive.sh (relevé + snapshot)</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "anchor.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
