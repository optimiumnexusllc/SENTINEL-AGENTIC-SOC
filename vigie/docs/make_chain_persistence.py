#!/usr/bin/env python3
"""docs/screenshots/chain_persistence.png : moteur Scale — bornes temporelles honnetes
(first_seen/last_seen/span_seconds) sur chaque enveloppe de correlation, agregees en un
indicateur de PERSISTANCE d'attaque par (tenant, chaine). v4.38.36."""
import os
import cairosvg

W, H = 1180, 600
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


# --- Enveloppe de correlation : le champ raw s'enrichit de bornes temporelles. ---
env_lines = [
    ('{ "class_name": "detection_finding", "family": "authentication",', SUB),
    ('  "finding": { "mitre": "T1110.003", "tactic": "TA0006" },', SUB),
    ('  "raw": { "pattern": "pulverisation", "source_ip": "203.0.113.21",', SUB),
    ('           "distinct_users": 5, "window_seconds": 300,', SUB),
    ('           "first_seen": 1700000000000,  // plus ancien signal en fenetre', CYAN),
    ('           "last_seen":  1700000004000,  // signal declencheur', CYAN),
    ('           "span_seconds": 4 } }          // duree couverte par la salve', CYAN),
]
env = ""
y = 204
for line, col in env_lines:
    env += t(70, y, col, line, 10.3, True, "600" if col == CYAN else "400")
    y += 15.5

# --- Deux salves (deux IP) a une heure d'ecart -> deux enveloppes, meme motif. ---
TL_X, TL_Y, TL_W = 640, 232, 460
burst = ""
burst += f'<line x1="{TL_X}" y1="{TL_Y}" x2="{TL_X+TL_W}" y2="{TL_Y}" stroke="#24324a" stroke-width="2"/>'
for frac, lab, ip in [(0.04, "t0", "203.0.113.21"), (0.96, "t0 +1h", "203.0.113.22")]:
    x = TL_X + frac * TL_W
    burst += f'<circle cx="{x}" cy="{TL_Y}" r="6" fill="{AMBER}"/>'
    burst += t(x, TL_Y - 14, INK, lab, 10, True, "700", "middle")
    burst += t(x, TL_Y + 22, SUB, ip, 8.5, True, "400", "middle")
burst += t(TL_X + TL_W / 2, TL_Y + 44, SUB, "2 salves de pulverisation, meme motif", 9.5, False, "400", "middle")

# --- Agregat chain_persistence : min first_seen / max last_seen par (tenant, motif). ---
rows = [
    ("tenant", "corp"),
    ("pattern", "pulverisation"),
    ("mitre / tactic", "T1110.003 / TA0006"),
    ("first_seen", "1700000000000"),
    ("last_seen", "1700003604000"),
    ("active_seconds", "3604  (~1 h)"),
    ("count", "2 declenchements"),
]
agg = ""
y = 378
for k, v in rows:
    hot = k in ("active_seconds", "count")
    agg += t(96, y, SUB, k, 11, True, "400")
    agg += t(300, y, CYAN if hot else INK, v, 11.5, True, "700" if hot else "500")
    y += 23

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Moteur Scale : persistance d'attaque, bornee honnetement", 21, False, "700")}
{t(40, 72, SUB, "Chaque enveloppe de correlation porte des bornes temporelles ; leur agregation dit depuis combien de temps une chaine est active, sans re-correler.", 10.6)}

{box(48, 100, 540, 72, CYAN)}
{t(70, 126, CYAN, "1) Enveloppe enrichie (champ raw)", 12.5, False, "700")}
{t(70, 146, SUB, "bornes = plus ancien signal en fenetre .. declencheur", 10)}
{box(48, 184, 540, 124, "#24324a")}
{env}

{box(612, 100, 520, 72, AMBER)}
{t(634, 126, AMBER, "2) Plusieurs salves dans le temps", 12.5, False, "700")}
{box(612, 184, 520, 110, "#24324a")}
{burst}

{box(48, 318, 1084, 212, VIOLET)}
{t(70, 344, VIOLET, "3) chain_persistence(detections) -&gt; agregat par (tenant, motif)", 12.5, False, "700")}
{agg}
{t(612, 372, SUB, "Repond a : « depuis combien de temps cette", 11)}
{t(612, 392, SUB, "chaine est-elle active ? » -&gt; min(first_seen),", 11)}
{t(612, 412, SUB, "max(last_seen) a travers les enveloppes.", 11)}
{t(612, 446, INK, "Honnetete (CLAUDE.md §4) :", 11, False, "700")}
{t(612, 466, SUB, "une enveloppe sans bornes (non correlee) est", 10.5)}
{t(612, 484, SUB, "ignoree ; mono-evenement -&gt; first == last, span 0 ;", 10.5)}
{t(612, 502, SUB, "jamais de span negatif (garde horloge).", 10.5)}

{t(40, 566, SUB, "8 detecteurs instrumentes (bornes dans raw). Pose la brique du panneau « active depuis N jours ». Non-regression : Scale 160, API 423, portail 215. v4.38.36.", 10.3)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "chain_persistence.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
