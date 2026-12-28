#!/usr/bin/env python3
"""docs/screenshots/connectors.png : connecteurs d'ingestion multi-source ->
enveloppe OCSF-lite commune -> bus par tenant -> detection ATT&amp;CK -> playbooks."""
import os
import cairosvg

W, H = 1180, 600
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, RED, VIOLET, BLUE = "#22D3EE", "#22C55E", "#F59E0B", "#EF4444", "#A78BFA", "#60A5FA"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


def arrow(x1, y1, x2, y2, col=CYAN):
    return (f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="2" '
            f'marker-end="url(#a)"/>')


sources = [
    ("AWS CloudTrail", "cloud / identite", BLUE, "T1136 · T1562 · T1110"),
    ("Microsoft Entra ID", "identite", VIOLET, "T1110 · T1078"),
    ("Okta", "identite (IdP)", CYAN, "T1110 · T1562 · T1078"),
    ("Google Workspace", "SaaS / identite", GREEN, "T1110 · T1136 · T1562"),
    ("Microsoft 365", "SaaS / email", BLUE, "T1114 · T1530 · T1098"),
    ("CrowdStrike Falcon", "EDR endpoint", AMBER, "technique ATT&amp;CK native"),
    ("Cloudflare", "bordure (WAF / ZTNA)", RED, "T1190 · T1498 · T1595 · T1133"),
    ("GitHub Enterprise", "VCS / CI-CD (supply-chain)", VIOLET, "T1195 · T1213 · T1098 · T1562"),
    ("Proofpoint TAP", "email (sous-technique)", RED, "T1566.001 · T1566.002"),
    ("Wazuh", "SIEM (canonique)", GREEN, "T1110 · T1486 …"),
]
srcs = ""
sx, sy, sh = 40, 88, 33
for i, (name, kind, col, tech) in enumerate(sources):
    y = sy + i * (sh + 2)
    srcs += box(sx, y, 250, sh, col)
    srcs += t(sx + 16, y + 13, INK, name, 10.5, False, "700")
    srcs += t(sx + 16, y + 23, SUB, kind, 8)
    srcs += t(sx + 16, y + 30, SUB, tech, 7, True)
    srcs += arrow(sx + 250, y + sh / 2, 410, 300, CYAN)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Connecteurs d'ingestion multi-source", 22, False, "700")}
{t(40, 74, SUB, "scale/sentinel_connectors.py — EDR, cloud et identite mappes vers la MEME enveloppe OCSF-lite que Wazuh : une seule chaine de traitement.", 12)}

{t(40, 108, SUB, "SOURCES", 11, False, "700")}
{srcs}

{box(410, 250, 210, 100, CYAN)}
{t(515, 278, INK, "Adaptateur OCSF-lite", 13, False, "700", "middle")}
{t(515, 300, SUB, "famille · severite · observables", 10, False, "400", "middle")}
{t(515, 318, SUB, "finding.mitre · tenant", 10, True, "400", "middle")}
{t(515, 338, SUB, "source inconnue -> DLQ", 10, False, "400", "middle")}
{arrow(620, 300, 690, 300)}

{box(690, 250, 180, 100, GREEN)}
{t(780, 284, INK, "Bus semantique", 13, False, "700", "middle")}
{t(780, 306, SUB, "events.&lt;tenant&gt;", 11, True, "400", "middle")}
{t(780, 326, SUB, "cloisonne · DLQ · replay", 10, False, "400", "middle")}
{arrow(870, 300, 940, 300)}

{box(940, 230, 200, 70, VIOLET)}
{t(1040, 258, INK, "Detection ATT&amp;CK", 13, False, "700", "middle")}
{t(1040, 280, SUB, "enrich() -> technique", 10, True, "400", "middle")}
{arrow(1040, 300, 1040, 330)}
{box(940, 330, 200, 60, AMBER)}
{t(1040, 356, INK, "Playbooks de reponse", 12, False, "700", "middle")}
{t(1040, 378, SUB, "pb-ransomware, pb-brute-force…", 9, False, "400", "middle")}

{box(40, 470, 1100, 100, VIOLET)}
{t(60, 498, INK, "Pourquoi c'est structurant", 13, False, "700")}
{t(60, 522, SUB, "• Une alerte EDR, un evenement CloudTrail et une connexion Entra ID produisent la MEME enveloppe -> meme bus, meme detection, meme playbook.", 11)}
{t(60, 542, SUB, "• Cloisonnement tenant preserve (events.&lt;tenant&gt;). Isolation prouvee par test. Evenement illisible route en DLQ, jamais perdu, jamais bloquant.", 11)}
{t(60, 562, SUB, "• 10 sources, enveloppe commune, 60 tests Scale (dont integration bus multi-source). Deterministe, stdlib, extensible par un simple adaptateur.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "connectors.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
