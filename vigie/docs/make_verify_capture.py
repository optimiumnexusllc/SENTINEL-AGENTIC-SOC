#!/usr/bin/env python3
"""Génère docs/screenshots/verify.png : vérification d'une archive de relevé
côté auditeur (openssl seul) — cohérence empreinte/sceau, authenticité HMAC,
horodatage RFC 3161 — sans Vigie ni rejeu de la génération. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 540
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER, RED = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B", "#EF4444"


def box(x, y, w, h, title, lines, accent):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+18}" y="{y+30}" fill="{INK}" font-size="15" font-weight="700">{title}</text>'
    yy = y + 54
    for ln in lines:
        s += f'<text x="{x+18}" y="{yy}" fill="{SUB}" font-size="12.5">{ln}</text>'
        yy += 21
    return s


def check(x, y, label, color):
    return (f'<circle cx="{x+8}" cy="{y-4}" r="7" fill="none" stroke="{color}" stroke-width="2"/>'
            f'<text x="{x+24}" y="{y}" fill="{INK}" font-size="13">{label}</text>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="52" fill="{INK}" font-size="24" font-weight="700">Vérification d'archive, côté auditeur (openssl seul)</text>
<text x="40" y="80" fill="{CYAN}" font-size="14">verify-archive.sh : prouve l'intégrité d'un RELEVÉ ou d'un SNAPSHOT archivé SANS Vigie ni rejeu de la génération</text>

{box(40, 118, 360, 180, "Entrées (coffre WORM)", ["RELEVÉ : releve.pdf + receipt.json", "SNAPSHOT : snapshot.json (posture)", "+ .tsr (jeton RFC 3161, option)", "--key &lt;cle&gt;  --ca &lt;tsa-ca.pem&gt;  (option)"], CYAN)}

<rect x="470" y="118" width="770" height="180" rx="12" fill="{PANEL}" stroke="{GREEN}"/>
<text x="488" y="148" fill="{INK}" font-size="15" font-weight="700">Contrôles</text>
{check(488, 182, "RELEVÉ : empreinte reçu == PDF  ·  SNAPSHOT : empreinte recalculée (verify.ts)", GREEN)}
{check(488, 212, "RELEVÉ : sceau reçu == sceau imprimé dans le PDF", GREEN)}
{check(488, 242, "HMAC-SHA256(empreinte, clé) == sceau  (origine attestée, si --key)", GREEN)}
{check(488, 272, "openssl ts -verify -digest … -in .tsr  (date, si --ca)", GREEN)}

<rect x="40" y="330" width="1200" height="120" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="360" fill="{INK}" font-size="15" font-weight="700">Verdict</text>
<text x="60" y="388" fill="{GREEN}" font-size="13">Tout cohérent -> code 0 : « ARCHIVE VÉRIFIÉE : cohérente et scellée (dans la limite des contrôles exécutés) ».</text>
<text x="60" y="410" fill="{RED}" font-size="13">Empreinte/sceau divergent, ou HMAC faux -> code ≠ 0 : « ARCHIVE REJETÉE ». Altération détectée (testé).</text>
<text x="60" y="436" fill="{AMBER}" font-size="13">Portée honnête : atteste la cohérence et le scellement, PAS la posture vivante du tenant (ré-émettre pour cela).</text>

<text x="40" y="500" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · scripts/verify-archive.sh (relevé + snapshot) · compliance/verify.ts : verifyArchive + verifySnapshot</text>
<text x="40" y="522" fill="{SUB}" font-size="12">Clé symétrique : seul le détenteur recalcule le HMAC ; sans clé, le contrôle d'origine est honnêtement « SKIP ».</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "verify.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
