#!/usr/bin/env python3
"""docs/screenshots/architecture.png : vue d'ensemble -- les deux produits, les ponts SSOT
(gardes CI) et les trois boucles deterministes (persistance, largeur, gouvernance). v4.38.67."""
import os
import cairosvg

W, H = 1400, 1020
BG, INK, SUB = "#0b1220", "#e6edf7", "#9bb3c7"
SENT, VIG = "#0e1b2e", "#101a30"
CYAN, GREEN, AMBER, RED, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#F87171", "#A78BFA"
MONO = "DejaVu Sans Mono,monospace"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, stroke, fill="#111a2e", rx=10, sw=1):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'


def t(x, y, c, s, size=12, weight="400", anchor="start", mono=False):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{esc(s)}</text>')


def arrow(x1, y1, x2, y2, col=VIOLET, sw=2):
    import math
    ang = math.atan2(y2 - y1, x2 - x1)
    ax, ay = x2 - 9 * math.cos(ang), y2 - 9 * math.sin(ang)
    p1 = (ax - 5 * math.cos(ang - 1.57), ay - 5 * math.sin(ang - 1.57))
    p2 = (ax - 5 * math.cos(ang + 1.57), ay - 5 * math.sin(ang + 1.57))
    return (f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="{sw}"/>'
            f'<polygon points="{x2},{y2} {p1[0]:.1f},{p1[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}" fill="{col}"/>')


def chip(x, y, w, label, col, mono=True):
    return box(x, y, w, 30, col, "#0b1220", 7) + t(x + 12, y + 20, INK, label, 11, "400", "start", mono)


s = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">']
s.append(f'<rect width="{W}" height="{H}" fill="{BG}"/>')
s.append(t(40, 48, INK, "SENTINEL-AGENTIC-SOC + Vigie — architecture deterministe", 24, "700"))
s.append(t(40, 74, SUB, "Deux produits, une source unique par sujet (ponts SSOT gardes en CI), et des controles deterministes qui tranchent avant tout effet (l'IA propose, le code verifie).", 11.5))

# ---- SENTINEL column ----
s.append(box(40, 96, 420, 430, CYAN, SENT, 12, 2))
s.append(t(60, 124, CYAN, "SENTINEL-AGENTIC-SOC", 15, "700"))
s.append(t(60, 144, SUB, "Installeur bash autonome (Wazuh 4.14, Python stdlib)", 10.5))
s.append(chip(60, 160, 380, "content/  pack de detection (74 techniques ATT&CK)", GREEN))
s.append(chip(60, 198, 380, "sentinel-soc coverage  /  datasources  (console)", GREEN))
s.append(chip(60, 236, 380, "scale/  moteur de correlation (8 detecteurs)", GREEN))
s.append(t(60, 292, SUB, "Controles deterministes (Python, testes) :", 11, "700"))
s.append(chip(60, 304, 380, "chain_persistence  (duree d'une chaine)", CYAN))
s.append(chip(60, 342, 380, "kill_chain_progression  (largeur par hote)", CYAN))
s.append(chip(60, 380, 380, "data_source_coverage  (SPOF de collecte)", CYAN))
s.append(chip(60, 418, 380, "sentinel_detections.coverage  (posture)", CYAN))
s.append(t(60, 470, SUB, "Copilot NL->SIEM, autolock, SOAR local, BAS/pentest,", 10))
s.append(t(60, 486, SUB, "pare-feu — tout dans un seul artefact a auditer.", 10))

# ---- SSOT bridges (center) ----
s.append(box(500, 150, 360, 300, VIOLET, "#161327", 12, 2))
s.append(t(520, 178, VIOLET, "Ponts SSOT (exports gardes CI)", 13, "700"))
s.append(t(520, 196, SUB, "regenere + git diff --exit-code", 10))
for i, (name) in enumerate([
    "attack-map.json",
    "correlation-chains.json",
    "attack-capability.json",
    "datasource-coverage.json",
]):
    s.append(chip(520, 214 + i * 42, 320, name, VIOLET))
s.append(t(520, 406, SUB, "Le catalogue Python est la source ; le portail", 10))
s.append(t(520, 422, SUB, "consomme le JSON exporte — jamais de 2e verite.", 10))

# ---- Vigie column ----
s.append(box(900, 96, 460, 430, CYAN, VIG, 12, 2))
s.append(t(920, 124, CYAN, "Vigie — SOC-as-a-Service", 15, "700"))
s.append(t(920, 144, SUB, "NestJS API + Next.js portail + PostgreSQL 17 (RLS)", 10.5))
s.append(chip(920, 160, 420, "apps/api  (contrats OpenAPI, RFC 9457, OTel)", GREEN))
s.append(chip(920, 198, 420, "apps/portal  (WCAG 2.1 AA, degradation honnete)", GREEN))
s.append(chip(920, 236, 420, "packages/db  RLS forcee — 19 controles, hors tenant 404", GREEN))
s.append(t(920, 292, SUB, "Controles deterministes (TS, testes) :", 11, "700"))
s.append(chip(920, 304, 420, "attack-persistence  /  attack-breadth", CYAN))
s.append(chip(920, 342, 420, "approval-sla  (file 4-eyes)  /  scorecard", CYAN))
s.append(chip(920, 380, 420, "measures-coverage  NIS2 / DORA / CRA", CYAN))
s.append(chip(920, 418, 420, "seal  (SHA-256 + HMAC + RFC 3161)", CYAN))
s.append(t(920, 470, SUB, "Tenant_id issu de l'identite, jamais du corps.", 10))
s.append(t(920, 486, SUB, "Aucune action a effet sans controle en amont.", 10))

# bridges arrows
s.append(arrow(460, 300, 500, 300, VIOLET))
s.append(arrow(860, 300, 900, 300, VIOLET))

# ---- Three loops (bottom) ----
ly = 560
s.append(t(40, ly, INK, "Trois boucles deterministes — du signal a la note, une seule source par boucle", 15, "700"))

loops = [
    ("Boucle PERSISTANCE (duree)", RED, [
        "chain_persistence / attack-persistence",
        "-> tuile analyste (campagnes actives)",
        "-> rapport : ligne \"Menace\"",
        "-> SOAR : pb-persistent-campaign",
        "-> note : -6 / chaine",
    ]),
    ("Boucle LARGEUR (multi-techniques)", AMBER, [
        "kill_chain_progression / attack-breadth",
        "-> tuile analyste (multi-techniques)",
        "-> rapport : ligne \"Menace (largeur)\"",
        "-> SOAR : pb-multi-stage-campaign",
        "-> note : -5 / entite",
    ]),
    ("Boucle GOUVERNANCE (4-eyes)", CYAN, [
        "engine -> decision needs_approval",
        "-> file transverse actionnable (responder)",
        "-> SLA + rapport : ligne \"Gouvernance\"",
        "-> note : -4 / action hors delai",
        "-> audit_log (append-only, lisible)",
    ]),
]
bx = 40
for title, col, rows in loops:
    s.append(box(bx, ly + 20, 430, 230, col, "#111a2e", 12, 2))
    s.append(t(bx + 18, ly + 48, col, title, 13, "700"))
    yy = ly + 74
    for i, r in enumerate(rows):
        mark = "•" if i == 0 else " "
        s.append(t(bx + 18, yy, INK if i == 0 else SUB, f"{mark} {r}", 11, "700" if i == 0 else "400"))
        yy += 30
    bx += 450

s.append(t(40, ly + 272, SUB, "Conformite : NIS2 (art. 21) + DORA (chap. II) + CRA (annexe I) relies aux memes controles, scelles et horodates dans le releve PDF (preuve opposable).", 10.5))
s.append(t(40, ly + 292, SUB, "Tests : API 496 · RLS 19 · portail 249 · content 81 · scale 165. Commits pousses en tant qu'OPTIMIUM NEXUS LLC. v4.38.67.", 10.5))

s.append('</svg>')
svg = "\n".join(s)
out = os.path.join(os.path.dirname(__file__), "screenshots", "deterministic_architecture.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
