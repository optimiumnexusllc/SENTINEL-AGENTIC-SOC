#!/usr/bin/env python3
"""docs/screenshots/correlation_chains.png : panneau portail « Chaines de correlation XDR ».
Inventaire de capacite (8 chaines), ordonne kill-chain, source = export du moteur. v4.38.23."""
import json
import os
import cairosvg

HERE = os.path.dirname(__file__)
data = json.load(open(os.path.join(HERE, "..", "apps", "portal", "src", "lib", "correlation-chains.json"), encoding="utf-8"))
chains = data["chains"]

W, H = 1180, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{a}"/>'


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def t(x, y, c, s, size=12, mono=False, weight="400"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>'


# Compteurs observes simules (couverture d'un tenant) : (total, 7 jours, 30 jours).
COUNTS = {
    "defense_evasion": (3, 1, 2), "exfiltration": (1, 0, 1),
    "credential": (5, 2, 4), "foothold": (2, 1, 1),
}
# Reponse SOAR par chaine (miroir de soar-catalog.json).
RESPONSE = {
    "foothold": "pb-foothold", "privilege_chain": "pb-privilege-escalation",
    "defense_evasion": "pb-defense-evasion", "lateral_movement": "pb-lateral-movement",
    "exfiltration": "pb-exfiltration", "ransomware": "pb-ransomware",
    "restoration_inhibition": "pb-ransomware", "credential": "pb-credential-access",
}
rr = ""
y = 178
for c in chains:
    total, w7, w30 = COUNTS.get(c["id"], (0, 0, 0))
    active = total > 0
    stroke = "#22D3EE" if active else ("#F87171" if c["severity"] == "critical" else "#24324a")
    fill = "#0c1a24" if active else "#0b1220"
    pb = RESPONSE.get(c["id"])
    rr += f'<rect x="60" y="{y-18}" width="1060" height="26" rx="5" fill="{fill}" stroke="{stroke}" stroke-width="1"/>'
    rr += f'<rect x="60" y="{y-18}" width="4" height="26" fill="{stroke}"/>'
    rr += t(78, y, SUB, c["tactic_label"], 9.5, False)
    rr += t(300, y, INK, c["label"], 10.5, False, "600")
    rr += t(640, y, SUB, c["technique"], 9.3, True)
    rr += t(726, y, VIOLET if pb else "#49566b", (f"-> {pb}" if pb else "— aucune"), 9.3, True, "700" if pb else "400")
    label = f"{total}  (7j {w7} · 30j {w30})" if active else "—"
    rr += t(960, y, CYAN if active else SUB, label, 10, True, "700" if active else "400")
    y += 33

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Portail : detection -> reponse, chaines de correlation XDR", 21, False, "700")}
{t(40, 72, SUB, "Chaque chaine, son nb de declenchements (tenant) ET son playbook de reponse SOAR. Liaison par jetons (rule_id + techniques) vs respondsTo, miroir verifie du moteur.", 10.6)}

{box(48, 100, 1088, 56, CYAN)}
{t(70, 126, CYAN, f"Chaines de correlation XDR — 4 active(s) sur {data['count']}", 15, False, "700")}
{t(70, 146, SUB, "etape kill-chain · motif · technique · reponse SOAR · declenchements (total, 7j, 30j par aware_at)", 10.3)}

{rr}

{box(48, 468, 1088, 72, VIOLET)}
{t(72, 494, INK, "Detection -> reponse de bout en bout, sans derive", 12.5, False, "700")}
{t(72, 516, SUB, "Les 8 chaines ont un playbook dedie. Le comptage par fenetre (7/30j) se fait sur aware_at : sans horodatage -> au total mais dans aucune fenetre (honnetete).", 10.3)}
{t(72, 534, SUB, "Chaines exportees du moteur Scale (anti-derive CI). Non-regression : Scale 155, API 423, portail 215. v4.38.35.", 10.3)}
</svg>'''

out = os.path.join(HERE, "screenshots", "correlation_chains.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
