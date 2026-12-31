#!/usr/bin/env python3
"""docs/screenshots/network_posture_loop.png : boucle COMPLETE posture reseau SENTINEL -> Vigie,
desormais alimentee de bout en bout (endpoint + table RLS + tuile portail). v4.38.28."""
import os
import cairosvg

W, H = 1180, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{s}</text>'


def arrow(x1, y, x2, col):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-10}" y2="{y}" stroke="{col}" stroke-width="2"/>'
            f'<path d="M{x2-10},{y-6} L{x2},{y} L{x2-10},{y+6} Z" fill="{col}"/>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Boucle fermee : posture reseau SENTINEL -&gt; portail Vigie", 21, False, "700")}
{t(40, 72, SUB, "La surface d'administration mesuree par SENTINEL alimente desormais la tuile de score du portail, de bout en bout (plus de prop latente).", 11)}

{box(44, 110, 268, 150, AMBER)}
{t(66, 136, AMBER, "1. SENTINEL (pare-feu)", 12, False, "700")}
{t(66, 162, SUB, "Posture admin mesuree :", 10.3, True)}
{t(66, 182, INK, "ADMIN_CIDR=any -&gt; open", 10.3, True)}
{t(66, 200, INK, "203.0.113.0/24 -&gt; restricted", 10.3, True)}
{t(66, 226, SUB, "(récap pare-feu, piste b)", 10, True)}

{arrow(316, 185, 360, CYAN)}

{box(364, 110, 300, 150, CYAN)}
{t(386, 136, CYAN, "2. API Vigie (ecriture)", 12, False, "700")}
{t(386, 162, GREEN, "PUT /v1/admin/network-posture", 9.8, True, "700")}
{t(386, 184, SUB, "tenant_id depuis l'IDENTITE,", 10, True)}
{t(386, 200, SUB, "jamais le corps (§2).", 10, True)}
{t(386, 224, INK, "upsert table network_posture", 9.8, True)}
{t(386, 242, VIOLET, "RLS forcee, fail-closed", 10, True, "700")}

{arrow(668, 185, 712, CYAN)}

{box(716, 110, 420, 150, GREEN)}
{t(738, 136, GREEN, "3. Portail (tuile de score)", 12, False, "700")}
{t(738, 162, SUB, "GET /v1/admin/network-posture", 9.8, True)}
{t(738, 180, SUB, "(404 -&gt; aucun signal affiche)", 9.8, True)}
<rect x="736" y="192" width="384" height="56" rx="6" fill="#0b1220" stroke="{AMBER}"/>
<rect x="736" y="192" width="4" height="56" fill="{AMBER}"/>
{t(752, 214, AMBER, "Surface admin ouverte a tous", 11, False, "700")}
{t(752, 234, SUB, "SSH (22) et API (55000) exposes — a restreindre", 9.5)}

{box(44, 286, 1092, 90, VIOLET)}
{t(68, 312, INK, "Cloisonnement tenant de bout en bout", 12.5, False, "700")}
{t(68, 336, SUB, "• Table network_posture : politique RLS forcee (contrôle 18 du test d'isolation). Hors tenant -&gt; aucune ligne visible -&gt; 404.", 10.5)}
{t(68, 356, SUB, "• Contrat OpenAPI mis a jour dans le meme changement (contracts-first §1). Degradation honnete : 404 quand rien n'est remonte, pas de valeur par defaut.", 10.5)}

{box(44, 392, 1092, 86, CYAN)}
{t(68, 418, INK, "Non-regression", 12.5, False, "700")}
{t(68, 442, SUB, "• e2e API (7) : upsert/relecture, open force admin_cidr=null, surface invalide 400, plage requise si restricted, isolation tenant 404, role admin requis.", 10.5)}
{t(68, 462, SUB, "• RLS 18 contrôles · tuile portail (describeNetworkPosture). Scale 155 · API 414 · portail 209. v4.38.28.", 10.5)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "network_posture_loop.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
