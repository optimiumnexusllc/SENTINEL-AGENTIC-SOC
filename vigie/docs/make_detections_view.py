#!/usr/bin/env python3
"""docs/screenshots/detections_view.png : la vue analyste des detections SENTINEL
dans le portail — incidents correles avec technique ATT&CK et IP source."""
import os
import cairosvg

W, H = 1180, 500
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


# lignes de detection (technique, severite, ip, statut, couleur severite)
rows = [
    ("T1110.003", "S2", "203.0.113.5", "dans les delais", AMBER, "Pulverisation de mots de passe"),
    ("T1190", "S1", "198.51.100.9", "acquittement en retard", RED, "Exploitation appli exposee"),
    ("T1566.001", "S2", "203.0.113.44", "pris en charge", AMBER, "Hameconnage piece jointe"),
    ("T1195", "S1", "na", "dans les delais", RED, "Compromission supply-chain"),
    ("T1595", "S3", "45.9.12.3", "echeance proche", GREEN, "Scan actif"),
]
rowsvg = ""
for i, (mitre, sev, ip, ack, col, label) in enumerate(rows):
    y = 150 + i * 56
    rowsvg += box(56, y, 1068, 46, col)
    rowsvg += t(74, y + 20, INK, mitre, 12, True, "700")
    rowsvg += t(74, y + 37, SUB, label, 9.5)
    rowsvg += box(240, y + 12, 36, 22, col)
    rowsvg += t(258, y + 27, col, sev, 11, True, "700", "middle")
    rowsvg += t(320, y + 28, SUB, ("source " + ip) if ip != "na" else "source inconnue", 10.5, True)
    rowsvg += t(560, y + 28, SUB, ack, 11)
    rowsvg += t(1106, y + 28, SUB, "-> incident", 10, False, "400", "end")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Vue analyste : les detections SENTINEL dans le portail", 22, False, "700")}
{t(40, 74, SUB, "GET /dashboard/detections — les incidents d'origine correlee (ref SENTINEL-...), enrichis de leur technique ATT&amp;CK et IP source.", 12)}
{t(56, 128, VIOLET, "TECHNIQUE", 10, False, "700")}
{t(248, 128, VIOLET, "SEV", 10, False, "700")}
{t(320, 128, VIOLET, "SOURCE", 10, False, "700")}
{t(560, 128, VIOLET, "ACQUITTEMENT", 10, False, "700")}
{rowsvg}
{t(56, 456, SUB, "• Technique et IP extraites de la reference sans regex ; un marqueur 'na' rend 'inconnu' (jamais d'invention). Statut d'acquittement reel (meme logique que /incidents/sla).", 10.5)}
{t(56, 476, SUB, "• Sens porte par le texte, jamais la couleur seule (WCAG). Cloisonne par tenant (RLS). 8 tests (6 API + 2 portail).", 10.5)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "detections_view.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
