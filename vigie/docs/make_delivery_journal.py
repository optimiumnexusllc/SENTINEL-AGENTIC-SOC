#!/usr/bin/env python3
"""docs/screenshots/delivery_journal.png : journal de livraison webhook + backoff
exponentiel. Un endpoint en panne n'est pas martelé ; chaque tentative est tracee."""
import os
import cairosvg

W, H = 1180, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{PANEL}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


# Backoff exponentiel : délais réels renvoyés par nextAttemptDelaySeconds().
delays = [("1er échec", "60 s", AMBER), ("2e", "300 s", AMBER),
          ("3e", "1500 s", RED), ("4e", "7500 s", RED), ("5e+", "21600 s (plafond)", RED)]
bx, bw, bgap = 64, 196, 12
bars = ""
for i, (label, val, col) in enumerate(delays):
    x = bx + i * (bw + bgap)
    bars += box(x, 150, bw, 60, col)
    bars += t(x + 14, 176, INK, label, 12, False, "700")
    bars += t(x + 14, 197, SUB, val, 11, True)
    if i < len(delays) - 1:
        bars += (f'<line x1="{x + bw}" y1="180" x2="{x + bw + bgap}" y2="180" '
                 f'stroke="{CYAN}" stroke-width="2" marker-end="url(#a)"/>')

# Lignes de journal (exemple représentatif).
rows = [
    ("ok",     "204", "2 notif", "12 ms", GREEN),
    ("échec",  "500", "1 notif", "34 ms", RED),
    ("échec",  "—",   "1 notif", "5002 ms (timeout)", RED),
    ("ok",     "204", "1 notif", "18 ms", GREEN),
]
ry = 324
journal = ""
for i, (st, code, cnt, dur, col) in enumerate(rows):
    y = ry + i * 26
    journal += t(624, y, col, ("● " + st), 11, True, "700")
    journal += t(712, y, SUB, ("HTTP " + code), 11, True)
    journal += t(812, y, SUB, cnt, 11, True)
    journal += t(900, y, SUB, dur, 11, True)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Livraison webhook : backoff exponentiel &amp; journal", 22, False, "700")}
{t(40, 74, SUB, "Un endpoint en panne n'est pas martelé : chaque échec repousse la prochaine tentative, et toute tentative est tracée.", 12)}

{t(40, 118, VIOLET, "BACKOFF — délai avant la prochaine tentative (f du nombre d'échecs cumulés)", 13, False, "700")}
{bars}

{box(40, 250, 540, 250, AMBER)}
{t(64, 278, INK, "Seules les notifications « dues » sont réessayées", 13, False, "700")}
{t(64, 304, SUB, "• Le dispatcher filtre next_attempt_at NULL ou échu.", 11)}
{t(64, 326, SUB, "• Un re-dispatch immédiat après un échec rend", 11)}
{t(76, 344, SUB, "delivered=0, failed=0 SANS rappeler l'endpoint.", 11)}
{t(64, 366, SUB, "• delivery_attempts et next_attempt_at portés par la", 11)}
{t(76, 384, SUB, "notification ; backoff propre à chacune.", 11)}
{t(64, 408, SUB, "• Délai plafonné à 6 h : pas de report infini.", 11)}
{t(64, 430, SUB, "• Prouvé en e2e : 500 -> journal ok=false, pas de", 11)}
{t(76, 448, SUB, "re-essai immédiat (hits=1 après re-dispatch).", 11)}
{t(64, 476, SUB, "• Fail-safe : échéance illisible -> considérée due.", 11)}

{box(600, 250, 540, 250, CYAN)}
{t(624, 278, INK, "Journal webhook_delivery (RLS, lecture seule)", 13, False, "700")}
{t(624, 302, SUB, "GET /notifications/deliveries?limit=50", 10, True)}
{journal}
{t(624, 440, SUB, "• Une ligne par tentative (succès ou échec).", 11)}
{t(624, 462, SUB, "• N'expose NI secret NI corps livré : statut, durée,", 11)}
{t(636, 480, SUB, "erreur seulement. Cloisonné par tenant (contrôle 16).", 11)}

{t(40, 532, SUB, "mesurer → noter → livrer → alerter → distribuer → OBSERVER. API 344 · RLS 16/16 · backoff +7 tests unit · e2e échec/journal.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "delivery_journal.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
