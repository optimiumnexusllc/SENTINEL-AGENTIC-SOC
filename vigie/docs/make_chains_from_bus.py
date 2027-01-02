#!/usr/bin/env python3
"""docs/screenshots/chains_from_bus.png : `sentinel-scale chains --from-bus --tenant` lit la
couverture observee DIRECTEMENT depuis le bus semantique (topic detections.&lt;tenant&gt;) -- plus de
fichier intermediaire. La console reflete les detections reelles que le moteur a publiees."""
import os
import cairosvg

W, H = 1200, 540
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
TERM_BG, TERM_BD = "#0a0f1a", "#1d2b3a"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}" text-anchor="{anchor}">{s}</text>'


rows = [
    (True,  "TA0005 Evasion defensive", "alteration des defenses ", "T1562", GREEN, "elevee", "1 (7j 1 · 30j 1)"),
    (True,  "TA0007 Decouverte       ", "reconnaissance sur hote ", "T1087", AMBER, "moyenne", "1 (7j 1 · 30j 1)"),
    (False, "TA0010 Exfiltration     ", "exfiltration            ", "T1041", RED, "critique", "—"),
]
term = ""
term += t(70, 300, "#7ee787", "$ sentinel-scale chains --from-bus --tenant corp", 12, True, "700")
term += t(70, 326, INK, "Couverture detection XDR (2 active(s) sur 9 · tenant corp)", 12, True, "700")
y = 352
for active, tac, motif, tech, sevc, sev, cnt in rows:
    mark = "●" if active else "○"
    term += t(70, y, GREEN if active else "#5b6b7d", mark, 12, True, "700")
    term += t(90, y, CYAN if active else SUB, tac, 10.5, True)
    term += t(300, y, INK if active else SUB, motif, 10.5, True)
    term += t(520, y, SUB, tech, 10.5, True)
    term += t(590, y, sevc, sev, 10.5, True, "700")
    term += t(690, y, INK if active else "#5b6b7d", cnt, 10.5, True)
    y += 23
term += t(70, y + 8, SUB, "... (6 autres chaines inactives)", 10, True)
term += t(70, y + 32, VIOLET, "Source : lu sur le bus : 2 detection(s) (topic detections.corp).", 10.3, True, "700")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Console Scale : la couverture observee lue directement sur le bus (--from-bus)", 21, False, "700")}
{t(40, 72, SUB, "Plus de fichier intermediaire : la console lit les detections REELLES que le moteur a publiees sur detections.&lt;tenant&gt;, et superpose la couverture.", 11.5)}

<!-- flow : moteur -> bus -> console -->
{box(48, 104, 300, 120, CYAN)}
{t(68, 130, CYAN, "1 · Moteur de correlation", 12, False, "700")}
{t(68, 154, SUB, "correlate_bus() derive les", 10.5, True)}
{t(68, 170, SUB, "detections (9 chaines) et les", 10.5, True)}
{t(68, 186, SUB, "publie, cloisonnees par tenant.", 10.5, True)}
{t(68, 210, INK, "bus.publish('detections', ...)", 10.3, True, "700")}

{t(360, 168, SUB, "&#8594;", 22, False, "700")}

{box(392, 104, 300, 120, VIOLET)}
{t(412, 130, VIOLET, "2 · Bus semantique", 12, False, "700")}
{t(412, 154, SUB, "topic detections.corp", 10.5, True)}
{t(412, 170, SUB, "append-only, offsets, retention.", 10.5, True)}
{t(412, 194, INK, "cloisonnement par tenant", 10.5, True)}
{t(412, 210, SUB, "(topic_for : pas de traversee).", 10.3, True)}

{t(704, 168, SUB, "&#8594;", 22, False, "700")}

{box(736, 104, 416, 120, GREEN)}
{t(756, 130, GREEN, "3 · Console (--from-bus)", 12, False, "700")}
{t(756, 154, SUB, "lit detections.corp (head->0),", 10.5, True)}
{t(756, 170, SUB, "applique coverage() (meme regle", 10.5, True)}
{t(756, 186, SUB, "que le portail), rend la carte.", 10.5, True)}
{t(756, 210, INK, "topic vide -> zero, rien masque", 10.3, True, "700")}

<!-- terminal -->
<rect x="40" y="248" width="1112" height="208" rx="8" fill="{TERM_BG}" stroke="{TERM_BD}"/>
<circle cx="62" cy="268" r="5" fill="#ff5f56"/><circle cx="80" cy="268" r="5" fill="#ffbd2e"/><circle cx="98" cy="268" r="5" fill="#27c93f"/>
<text x="596" y="272" fill="{SUB}" font-size="10" font-family="{MONO}" text-anchor="middle">sentinel-scale</text>
{term}

{box(40, 472, 1112, 44, VIOLET)}
{t(64, 499, SUB, "Degradation honnete : un topic absent/vide donne une couverture a zero (pas d'erreur, rien masque). Smoke-test --from-bus en CI. Scale 193 (+4). v4.38.88.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "chains_from_bus.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
