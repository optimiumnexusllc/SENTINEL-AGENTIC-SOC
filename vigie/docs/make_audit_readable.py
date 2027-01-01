#!/usr/bin/env python3
"""docs/screenshots/audit_readable.png : la piste d'audit rend les codes machine lisibles
(categorie + libelle FR), le code brut conserve en info-bulle. v4.38.61."""
import os
import cairosvg

W, H = 1180, 440
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, BADGE = "#22D3EE", "#14304a"
MONO = "DejaVu Sans Mono,monospace"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>')


cols = [("Horodatage", 60), ("Acteur", 250), ("Categorie", 380), ("Action", 560), ("Code brut (info-bulle)", 850)]
rows = [
    ("01/01 20:14", "u-admin", "Decision SOAR", "Action SOAR approuvee", "playbook_action_approved"),
    ("01/01 20:09", "u-resp", "Decision SOAR", "Action SOAR rejetee", "playbook_action_rejected"),
    ("01/01 19:42", "u-analyst", "Vulnerabilite", "Risque accepte", "risk_accept"),
    ("01/01 18:30", "u-analyst", "Incident", "Incident resolu", "incident_resolve"),
    ("01/01 17:05", "u-ops", "Vulnerabilite", "Priorites recalculees", "vuln_recompute"),
    ("01/01 16:50", "system", "Autre", "soar_block_ip", "soar_block_ip"),
]
head = "".join(t(x, 150, CYAN, name, 11.5, False, "700") for name, x in cols)
body = ""
ry = 178
for ts, actor, cat, label, raw in rows:
    body += t(60, ry, SUB, ts, 11, True)
    body += t(250, ry, INK, actor, 11, True)
    body += t(380, ry, SUB, cat, 11)
    # badge libelle lisible
    bw = 8 + len(label) * 7
    body += f'<rect x="556" y="{ry-14}" width="{bw}" height="21" rx="6" fill="{BADGE}" stroke="#25506e"/>'
    body += t(564, ry, "#bfe9f5", label, 11, False, "700")
    body += t(850, ry, SUB, raw, 10.5, True)
    ry += 34

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Piste d'audit : des codes machine rendus lisibles", 21, False, "700")}
{t(40, 72, SUB, "L'auditeur lit << Action SOAR approuvee >> au lieu de playbook_action_approved, avec la categorie -- le code brut reste en info-bulle (fidelite).", 10.6)}
{t(40, 90, SUB, "Classifieur pur et deterministe ; un code inconnu est categorise par prefixe et garde son code brut comme libelle (honnete : rien n'est masque).", 10.6)}

<rect x="40" y="118" width="1100" height="260" rx="9" fill="{PANEL}" stroke="{CYAN}"/>
{head}
<line x1="56" y1="160" x2="1124" y2="160" stroke="#24324a"/>
{body}

{t(40, 410, SUB, "Reserve au role admin, tenant-scope (RLS), append-only, export CSV. Portail 247. v4.38.61.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "audit_readable.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
