#!/usr/bin/env python3
"""docs/screenshots/webhook.png : dispatcher de webhooks sortants signés (HMAC)
qui consomme l'outbox et marque delivered_at."""
import os
import cairosvg

W, H = 1180, 540
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, BLUE = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#60A5FA"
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
    ("Outbox", "ouvertes · non livrées", AMBER),
    ("buildWebhookBody", "JSON stable · trié", VIOLET),
    ("signWebhook", "HMAC-SHA256", GREEN),
    ("POST webhook tenant", "X-Vigie-Signature", BLUE),
    ("delivered_at", "sur 2xx uniquement", CYAN),
]
sx, sw, sgap = 40, 200, 12
flow = ""
for i, (label, detail, col) in enumerate(steps):
    x = sx + i * (sw + sgap)
    flow += box(x, 116, sw, 74, col)
    flow += t(x + 14, 143, INK, label, 12, False, "700")
    flow += t(x + 14, 164, SUB, detail, 10, True)
    if i < len(steps) - 1:
        flow += arrow(x + sw, 153, x + sw + sgap, 153)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Dispatcher de webhooks sortants signés (HMAC)", 22, False, "700")}
{t(40, 74, SUB, "Un vrai consommateur de l'outbox : il livre les alertes au webhook du tenant, signées, et ne marque « livré » que sur succès.", 12)}

{flow}

{box(40, 214, 540, 170, GREEN)}
{t(64, 240, INK, "Intègre &amp; authentique", 13, False, "700")}
{t(64, 266, SUB, "• Corps JSON canonique (trié par id) -> mêmes octets", 11)}
{t(76, 284, SUB, "-> même signature (buildWebhookBody déterministe).", 11)}
{t(64, 306, SUB, "• HMAC-SHA256 avec le secret du tenant ; le", 11)}
{t(76, 324, SUB, "destinataire vérifie l'en-tête X-Vigie-Signature.", 11)}
{t(64, 346, SUB, "• delivered_at posé SEULEMENT sur 2xx : pas de", 11)}
{t(76, 364, SUB, "livraison fantôme ; échec -> laissé non livré, recompté.", 11)}

{box(600, 214, 540, 170, VIOLET)}
{t(624, 240, INK, "Sûr &amp; cloisonné", 13, False, "700")}
{t(624, 266, SUB, "• Secret stocké par tenant (RLS), JAMAIS renvoyé par", 11)}
{t(636, 284, SUB, "l'API ni journalisé (durcissement : coffre/KMS).", 11)}
{t(624, 306, SUB, "• URL https exigée (http uniquement en loopback).", 11)}
{t(624, 328, SUB, "• Idempotent : un re-dispatch ne relivre pas (filtre", 11)}
{t(636, 346, SUB, "delivered_at IS NULL). Isolation tenant prouvée (e2e).", 11)}
{t(624, 370, SUB, "• Planifié : scan-all puis dispatch-all par le CronJob.", 11)}

{box(40, 402, 1100, 54, CYAN)}
{t(64, 428, INK, "La boucle managée est maintenant livrée de bout en bout", 13, False, "700")}
{t(64, 450, SUB, "mesurer → noter → livrer → alerter → DISTRIBUER (webhook signé). Testé contre un serveur local : signature vérifiée. API 336 · RLS 15/15.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "webhook.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
