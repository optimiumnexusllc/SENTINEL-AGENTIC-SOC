#!/usr/bin/env python3
"""docs/screenshots/posture_timer.png : automatisation de la remontee de posture (timer systemd
+ auto-appel apres phase_firewall). La posture et donc la note restent a jour. v4.38.31."""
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


def arrow(x1, y, x2, col):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-10}" y2="{y}" stroke="{col}" stroke-width="2"/>'
            f'<path d="M{x2-10},{y-6} L{x2},{y} L{x2-10},{y+6} Z" fill="{col}"/>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Remontee de posture automatique (sans action manuelle)", 21, False, "700")}
{t(40, 72, SUB, "La posture reseau est transmise a Vigie des l'application du pare-feu ET periodiquement par un timer systemd : la note du rapport reste a jour.", 10.8)}

{box(48, 108, 340, 180, CYAN)}
{t(70, 134, CYAN, "1. A chaque pare-feu", 12, False, "700")}
{t(70, 160, SUB, "phase_firewall (install ou", 10.3, True)}
{t(70, 176, SUB, "sudo sentinel-soc firewall) :", 10.3, True)}
{t(70, 200, INK, "recap + derive", 10.3, True)}
{t(70, 220, GREEN, "-&gt; cmd_report_posture", 10.3, True, "700")}
{t(70, 238, SUB, "   (best-effort, ne bloque pas)", 10, True)}
{t(70, 262, GREEN, "-&gt; _install_posture_timer", 10.3, True, "700")}

{box(420, 108, 340, 180, VIOLET)}
{t(442, 134, VIOLET, "2. Timer systemd", 12, False, "700")}
{t(442, 160, SUB, "sentinel-posture.timer", 10.3, True)}
{t(442, 182, INK, "OnCalendar=hourly", 10.3, True, "700")}
{t(442, 200, SUB, "Persistent=true", 10, True)}
{t(442, 216, SUB, "RandomizedDelaySec=300", 10, True)}
{t(442, 240, SUB, "-&gt; sentinel-posture.service", 10, True)}
{t(442, 258, SUB, "   report-posture (oneshot)", 10, True)}

{box(792, 108, 344, 180, GREEN)}
{t(814, 134, GREEN, "3. Toujours a jour", 12, False, "700")}
{t(814, 162, SUB, "Vigie recoit la posture reelle", 10)}
{t(814, 180, SUB, "en continu -&gt; la tuile de score", 10)}
{t(814, 198, SUB, "ET la NOTE du rapport refletent", 10)}
{t(814, 216, SUB, "l'etat courant du pare-feu.", 10)}
{t(814, 244, AMBER, "Degradation honnete : sans", 9.8)}
{t(814, 260, AMBER, "VIGIE_API_* -&gt; aucun echec.", 9.8)}

{box(48, 304, 1088, 54, AMBER)}
{t(72, 326, INK, "Durci &amp; parametrable", 12, False, "700")}
{t(72, 348, SUB, "Service oneshot NoNewPrivileges ; EnvironmentFile optionnel (prefixe -) ; planification POSTURE_REPORT_TIME ; repertoire d'unites parametrable (tests).", 10.3)}

{box(48, 372, 1088, 54, CYAN)}
{t(72, 400, SUB, "Non-regression tests/test_posture_timer.sh (12/12) : unites generees, ExecStart, OnCalendar parametrable, degradation sans systemd, cablage phase_firewall. v4.38.31.", 10.3)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "posture_timer.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
