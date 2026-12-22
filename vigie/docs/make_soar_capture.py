#!/usr/bin/env python3
"""Génère docs/screenshots/soar.png : écran de décision SOAR du portail Vigie,
fidèle à app/playbooks/[id] (badges décision, 4-eyes, idempotence). SVG->PNG."""
import os
import cairosvg

W, H = 1280, 760
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER, RED = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B", "#EF4444"
NAV = ["Vulnérabilités", "Incidents", "Réponse", "Administration", "Onboarding", "Facturation"]


def esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def badge(x, y, text, color):
    w = 11 * len(text) + 24
    return (
        f'<rect x="{x}" y="{y-18}" width="{w}" height="26" rx="13" fill="{color}" opacity="0.18"/>'
        f'<text x="{x+12}" y="{y}" fill="{color}" font-size="13" font-weight="600">{esc(text)}</text>'
    )


def action_card(y, title, kind, decision, dec_color, state_line, extra):
    s = f'<rect x="300" y="{y}" width="950" height="96" rx="12" fill="{PANEL}" stroke="#223049"/>'
    s += f'<text x="326" y="{y+34}" fill="{INK}" font-size="16" font-weight="700">{esc(title)}</text>'
    s += badge(680, y + 34, decision, dec_color)
    s += f'<text x="326" y="{y+60}" fill="{SUB}" font-size="13">{esc(kind)} · {esc(state_line)}</text>'
    s += f'<text x="326" y="{y+82}" fill="{SUB}" font-size="13">{extra}</text>'
    return s


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<rect x="0" y="0" width="240" height="{H}" fill="{PANEL}"/>
<text x="28" y="54" fill="{INK}" font-size="24" font-weight="700">Vigie</text>
<text x="28" y="76" fill="{CYAN}" font-size="12" letter-spacing="1">SOC‑AS‑A‑SERVICE</text>
'''
y = 130
for item in NAV:
    active = item == "Réponse"
    if active:
        svg += f'<rect x="12" y="{y-22}" width="216" height="36" rx="8" fill="{VIOLET}" opacity="0.22"/>'
        svg += f'<rect x="12" y="{y-22}" width="4" height="36" rx="2" fill="{VIOLET}"/>'
    svg += f'<text x="32" y="{y}" fill="{INK if active else SUB}" font-size="15" font-weight="{700 if active else 400}">{esc(item)}</text>'
    y += 48

svg += f'''
<text x="300" y="54" fill="{INK}" font-size="24" font-weight="700">Playbook — Rançongiciel détecté</text>
<text x="300" y="78" fill="{SUB}" font-size="13">incident · WZ‑host12‑5500 · pb‑ransomware</text>
<rect x="300" y="96" width="950" height="40" rx="10" fill="{GREEN}" opacity="0.12"/>
<text x="318" y="121" fill="{GREEN}" font-size="13">Décisions idempotentes · re‑cliquer la même décision ne la rejoue pas · 4‑eyes (rôle responder)</text>
'''

svg += action_card(156, "Ouvrir un ticket d’incident", "open_ticket", "Automatique", CYAN,
                    "Approuvé", "Approuvé par system:auto — action sans effet destructif")
svg += action_card(268, "Isoler l’hôte du réseau", "isolate_host", "À approuver", AMBER,
                    "Approuvé", "Approuvé par u‑responder‑7 le 22 déc. 2026 · rejeu idempotent sans nouvel audit")
svg += action_card(380, "Désactiver le compte utilisateur", "disable_account", "Bloqué", RED,
                    "Proposé", "Bloqué : constat de gravité insuffisante — jamais approuvable (garde déterministe)")

svg += f'''
<rect x="300" y="496" width="950" height="150" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="326" y="528" fill="{SUB}" font-size="13" letter-spacing="1">JOURNAL (APPEND‑ONLY)</text>
<text x="326" y="560" fill="{INK}" font-size="14">playbook_action_approved · isolate_host · u‑responder‑7</text>
<text x="326" y="586" fill="{SUB}" font-size="13">Une décision contraire sur une action déjà décidée est refusée (409).</text>
<text x="326" y="616" fill="{CYAN}" font-size="13">L’IA propose, le code vérifie — chaque action à effet passe une garde déterministe.</text>

<text x="300" y="700" fill="{SUB}" font-size="12">Multi‑tenant · PostgreSQL + RLS · SOAR gouverné · audit append‑only · OTel</text>
<text x="300" y="724" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie, édition enterprise</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "soar.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
