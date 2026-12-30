#!/usr/bin/env python3
"""docs/screenshots/network_posture.png : posture reseau (surface admin) dans la tuile de
score du portail Vigie - boucle de visibilite SENTINEL -> Vigie. v4.38.17."""
import os
import cairosvg

W, H = 1180, 440
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Posture reseau dans la tuile de score (portail Vigie)", 22, False, "700")}
{t(40, 72, SUB, "La surface d'administration remontee par SENTINEL devient un signal de posture dans le portail - le sens passe par le texte, jamais la couleur seule (WCAG).", 11.5)}

<!-- tuile de score -->
{box(48, 100, 560, 250, "#24324a", "#0e1626")}
{t(70, 130, INK, "Note B", 15, False, "700")}
{t(140, 130, SUB, "· score 82/100 — posture de securite", 12)}
{t(70, 156, GREEN, "en hausse  ▲ +8 vs 2026-11", 11.5)}
{t(70, 180, SUB, "▁▂▃▅▆  (instantanes mensuels navigables)", 11.5, True)}
<rect x="66" y="198" width="524" height="52" rx="8" fill="#0b1220" stroke="{AMBER}" stroke-width="1"/>
<rect x="66" y="198" width="4" height="52" fill="{AMBER}"/>
{t(84, 220, AMBER, "Surface admin ouverte a tous", 12, False, "700")}
{t(84, 240, SUB, "SSH (22) et API (55000) exposes — a restreindre (ADMIN_CIDR)", 10.8)}
<rect x="66" y="262" width="524" height="52" rx="8" fill="#0b1220" stroke="{GREEN}" stroke-width="1"/>
<rect x="66" y="262" width="4" height="52" fill="{GREEN}"/>
{t(84, 284, GREEN, "Surface admin restreinte", 12, False, "700")}
{t(84, 304, SUB, "SSH (22) et API (55000) limites a 203.0.113.0/24", 10.8)}

{box(624, 100, 512, 250, VIOLET)}
{t(646, 130, VIOLET, "Boucle de visibilite SENTINEL -&gt; Vigie", 12.5, False, "700")}
{t(646, 160, SUB, "SENTINEL (pare-feu) expose la posture admin", 11, True)}
{t(646, 182, SUB, "   -&gt; Vigie la rend comme signal dans la tuile", 11, True)}
{t(646, 212, INK, "describeNetworkPosture() : lib pure", 11, True, "700")}
{t(646, 232, SUB, "   open -&gt; warn / restricted -&gt; ok / unknown -&gt; muted", 10.6, True)}
{t(646, 262, INK, "Honnete : surface inconnue rendue", 11, True, "700")}
{t(646, 282, SUB, "   explicitement (aucune invention)", 10.6, True)}
{t(646, 312, SUB, "Prop optionnelle : omise si non remontee.", 10.6, True)}

{box(48, 366, 1088, 52, CYAN)}
{t(72, 397, SUB, "Non-regression : test/network-posture.test.ts (4) + PostureTile.test.tsx (surface ouverte / omission). Portail : 190 tests. v4.38.17.", 10.8)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "network_posture.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
