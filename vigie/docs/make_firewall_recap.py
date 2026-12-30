#!/usr/bin/env python3
"""docs/screenshots/firewall_recap.png : 'sentinel-soc firewall' affiche la surface effective
port par port (source + posture), pas seulement 'N regles'. v4.38.16."""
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


# (port, service, source, posture_color, posture_text)
rows = [
    ("22/tcp", "SSH admin", "ADMIN_CIDR", RED, "[!] ouvert a tous"),
    ("55000/tcp", "API manager", "ADMIN_CIDR", RED, "[!] ouvert a tous"),
    ("443/tcp", "Console web", "USER_CIDR", GREEN, "restreint (10.0.0.0/8)"),
    ("80/tcp", "Redirection HTTPS", "USER_CIDR", GREEN, "restreint (10.0.0.0/8)"),
    ("1514/tcp", "Agents evenements", "AGENT_CIDR", GREEN, "restreint (192.168.0.0/16)"),
    ("1515/tcp", "Agents enrolement", "AGENT_CIDR", GREEN, "restreint (192.168.0.0/16)"),
]
rr = ""
y = 212
for port, svc, src, col, posture in rows:
    rr += t(70, y, CYAN, port, 12, True, "700")
    rr += t(185, y, INK, svc, 12, True)
    rr += t(430, y, SUB, src, 11, True)
    rr += t(600, y, col, posture, 12, True, "700")
    y += 31

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "sentinel-soc firewall : surface effective, port par port", 22, False, "700")}
{t(40, 72, SUB, "Apres application, le pare-feu ne dit plus seulement \u00ab N regles \u00bb : il liste chaque port ouvert, sa source et sa posture.", 12)}

{box(48, 108, 1088, 300, CYAN)}
{t(70, 136, GREEN, "$ sudo sentinel-soc firewall", 12.5, True, "700")}
{t(70, 162, SUB, "pare-feu actif : 8 regles", 11.5, True)}
{t(70, 190, INK, "Surface pare-feu effective (port -&gt; source) :", 11.5, True, "700")}
{rr}

{box(48, 428, 1088, 54, VIOLET)}
{t(72, 460, SUB, "Non-regression tests/test_firewall_recap.sh (8/8) : recap pilote par la conf (verifiable hors UFW) ; ouvert vs restreint teste sur ADMIN/USER/AGENT. v4.38.16.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "firewall_recap.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
