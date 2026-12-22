#!/usr/bin/env python3
"""Génère docs/screenshots/agent-flow.png : schéma du flux d'expédition
idempotente de l'agent compagnon Go (fidèle à vigie/agent). SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B"


def box(x, y, w, h, title, lines, accent):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+20}" y="{y+32}" fill="{INK}" font-size="17" font-weight="700">{title}</text>'
    yy = y + 58
    for ln in lines:
        s += f'<text x="{x+20}" y="{yy}" fill="{SUB}" font-size="13">{ln}</text>'
        yy += 23
    return s


def arrow(x1, y, x2, label, color):
    s = f'<line x1="{x1}" y1="{y}" x2="{x2-12}" y2="{y}" stroke="{color}" stroke-width="2"/>'
    s += f'<path d="M {x2-12} {y-6} L {x2} {y} L {x2-12} {y+6} Z" fill="{color}"/>'
    s += f'<text x="{(x1+x2)//2}" y="{y-12}" fill="{SUB}" font-size="12" text-anchor="middle">{label}</text>'
    return s


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="52" fill="{INK}" font-size="24" font-weight="700">Agent compagnon — expédition exactement‑une‑fois</text>
<text x="40" y="80" fill="{CYAN}" font-size="14">Go · stdlib uniquement · clé d'idempotence par événement · rejeu sûr</text>

{box(40, 120, 300, 170, "Agent (Go)", ["• détecte un signal hôte (Finding)", "• empreinte STABLE de l'événement", "• Idempotency‑Key = sha256(agent+fp)", "• réutilisée à CHAQUE tentative"], CYAN)}
{box(490, 120, 300, 170, "Agent‑gateway (mTLS)", ["• terminaison mTLS (cert client)", "• identité = CN du certificat", "• agent.id FORCÉ (anti‑usurpation)", "• relaie, jeton rôle 'ingest'"], VIOLET)}
{box(940, 120, 300, 170, "Ingestion Vigie", ["• registre ingest_receipt (RLS)", "• 1re livraison : traite + enregistre", "• redélivrance : rejoue, 0 doublon", "• réponse: kind, id, replayed"], GREEN)}

{arrow(340, 205, 490, "POST /v1/ingest/wazuh", CYAN)}
{arrow(790, 205, 940, "Idempotency‑Key", VIOLET)}

<!-- boucle de rejeu -->
<rect x="40" y="340" width="1200" height="150" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="60" y="372" fill="{INK}" font-size="16" font-weight="700">Rejeu sûr (Client.Ship)</text>
<text x="60" y="402" fill="{AMBER}" font-size="13">réseau / 5xx / 429  →  réessaye avec la MÊME clé (backoff) jusqu'à MaxAttempts</text>
<text x="60" y="428" fill="{SUB}" font-size="13">4xx (hors 429)  →  erreur définitive, aucun réessai (requête invalide)</text>
<text x="60" y="454" fill="{GREEN}" font-size="13">2xx  →  Result{{replayed}} ; une redélivrance reconnue n'ajoute ni ligne ni audit</text>
<text x="60" y="480" fill="{CYAN}" font-size="12">Couvert par tests Go (httptest) : clé transmise, rejeu 5xx même clé, pas de réessai 4xx, abandon après N.</text>

<text x="40" y="534" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie, édition enterprise · phase 3</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "agent-flow.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
