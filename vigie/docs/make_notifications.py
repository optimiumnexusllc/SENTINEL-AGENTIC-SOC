#!/usr/bin/env python3
"""docs/screenshots/notifications.png : outbox de notifications — dérivation
déterministe, idempotence, acquittement (GET/POST /notifications)."""
import os
import cairosvg

W, H = 1180, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED, VIOLET = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444", "#A78BFA"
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
    ("État mesuré", "posture · SLA · MTTR", CYAN),
    ("deriveNotifications()", "pur · déterministe", VIOLET),
    ("Outbox (table)", "1 ouverte / kind", GREEN),
    ("Acquittement", "POST /ack · audité", AMBER),
]
sx, sw, sgap = 40, 258, 20
flow = ""
for i, (label, detail, col) in enumerate(steps):
    x = sx + i * (sw + sgap)
    flow += box(x, 106, sw, 74, col)
    flow += t(x + 16, 134, INK, label, 14, False, "700")
    flow += t(x + 16, 158, SUB, detail, 11, True)
    if i < len(steps) - 1:
        flow += arrow(x + sw, 143, x + sw + sgap, 143)

alerts = [
    ("critical", "3 vulnérabilité(s) hors délai (dont 1 P1)", RED),
    ("high", "2 incident(s) non acquitté(s)", AMBER),
    ("warning", "Posture dégradée", VIOLET),
]
arows = ""
for i, (sev, subj, col) in enumerate(alerts):
    y = 266 + i * 32
    arows += f'<rect x="64" y="{y-20}" width="78" height="22" rx="5" fill="{col}"/>'
    arows += t(103, y - 4, "#06101d", sev, 10, False, "700", "middle")
    arows += t(156, y - 4, INK, subj, 12)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Outbox de notifications — « alerter »", 22, False, "700")}
{t(40, 74, SUB, "Dernier maillon après mesurer, noter, livrer. Enregistre l'intention d'alerte ; un dispatcher (webhook/email) la consomme et la marque livrée.", 12)}

{flow}

{box(40, 206, 620, 180, RED)}
{t(64, 230, INK, "Notifications ouvertes (exemple, par tenant)", 13, False, "700")}
{arows}
{t(64, 366, SUB, "GET /v1/notifications?open=1 — triées, sévérité textuelle (jamais la couleur seule).", 10)}

{box(680, 206, 460, 180, GREEN)}
{t(704, 230, INK, "Déterministe avant effet (CLAUDE.md §5)", 13, False, "700")}
{t(704, 256, SUB, "• Aucune alerte sans fait mesuré en amont.", 11)}
{t(704, 278, SUB, "• Idempotent : index unique partiel", 11)}
{t(716, 296, SUB, "(tenant, kind) WHERE non acquittée", 10, True)}
{t(716, 312, SUB, "+ ON CONFLICT DO NOTHING -> re-scan = 0 doublon.", 10)}
{t(704, 338, SUB, "• Acquitter clôt l'occurrence ; un scan ultérieur", 11)}
{t(716, 356, SUB, "en recrée une si le défaut persiste.", 11)}

{box(40, 398, 1100, 62, CYAN)}
{t(64, 424, INK, "Boucle de valeur managée complète", 13, False, "700")}
{t(64, 446, SUB, "mesurer (MTTA/MTTR, SLA) → noter (scorecard A→F) → livrer (rapport exécutif) → ALERTER (outbox). Cloisonné par tenant (contrôle RLS 15).", 11)}

{box(40, 472, 1100, 54, VIOLET)}
{t(64, 498, SUB, "Pur (deriveNotifications, testé 4 cas) + e2e (scan idempotent, ack, isolation B). API 329 · portail 149 · RLS 15/15. Panneau d'alertes sur l'accueil.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "notifications.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
