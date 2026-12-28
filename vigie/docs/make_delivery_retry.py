#!/usr/bin/env python3
"""docs/screenshots/delivery_retry.png : ré-essai manuel des livraisons webhook
apres reparation d'un endpoint — ré-arme le backoff, re-dispatche, audite."""
import os
import cairosvg

W, H = 1180, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


def arrow(x1, y1, x2, y2, col=CYAN):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="2" marker-end="url(#a)"/>'


steps = [
    ("Endpoint réparé", "l'opérateur corrige le webhook", GREEN),
    ("POST .../deliveries/retry", "rôle responder · audité", VIOLET),
    ("next_attempt_at = NULL", "backoff effacé (attempts gardé)", AMBER),
    ("re-dispatch immédiat", "ne pas attendre le délai", CYAN),
    ("delivered sur 2xx", "livré · journal ok=true", GREEN),
]
sx, sw, sgap = 40, 206, 11
flow = ""
for i, (label, detail, col) in enumerate(steps):
    x = sx + i * (sw + sgap)
    flow += box(x, 128, sw, 76, col)
    flow += t(x + 14, 156, INK, label, 11.5, False, "700")
    flow += t(x + 14, 178, SUB, detail, 9.5, True)
    if i < len(steps) - 1:
        flow += arrow(x + sw, 166, x + sw + sgap, 166)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Ré-essai manuel de livraison (après réparation)", 22, False, "700")}
{t(40, 74, SUB, "L'opérateur ne subit plus le délai exponentiel : il ré-arme le backoff et relance la livraison en un appel, audité.", 12)}

{flow}

{box(40, 230, 540, 220, AMBER)}
{t(64, 258, INK, "Chirurgical &amp; honnête", 13, False, "700")}
{t(64, 284, SUB, "• Efface SEULEMENT next_attempt_at des", 11)}
{t(76, 302, SUB, "notifications ouvertes, non livrées, en attente.", 11)}
{t(64, 324, SUB, "• NE touche PAS delivery_attempts : l'historique", 11)}
{t(76, 342, SUB, "d'échecs reste lisible dans le journal.", 11)}
{t(64, 364, SUB, "• Puis re-dispatch : livraison seulement si 2xx", 11)}
{t(76, 382, SUB, "(mêmes garanties que le dispatch normal).", 11)}
{t(64, 404, SUB, "• Prouvé en e2e : 500 -> backoff -> endpoint réparé", 11)}
{t(76, 422, SUB, "-> retry -> rearmed=1, delivered=1, hits=2.", 11)}

{box(600, 230, 540, 220, VIOLET)}
{t(624, 258, INK, "Tracé &amp; cloisonné", 13, False, "700")}
{t(624, 284, SUB, "• Rôle responder exigé (403 sinon).", 11)}
{t(624, 306, SUB, "• Audité : action webhook_delivery_retry dans", 11)}
{t(636, 324, SUB, "audit_log (qui, combien ré-armées), sous RLS.", 11)}
{t(624, 346, SUB, "• Cloisonné par tenant : un ré-essai de A ne", 11)}
{t(636, 364, SUB, "ré-arme jamais les notifications de B.", 11)}
{t(624, 386, SUB, "• Supervisé : l'alerte VigieWebhookLivraisonEn", 11)}
{t(636, 404, SUB, "Backoff retombe quand le backlog se vide.", 11)}
{t(624, 430, SUB, "mesurer → … → distribuer → observer → RÉPARER.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "delivery_retry.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
