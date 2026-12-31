#!/usr/bin/env python3
"""docs/screenshots/persistent_campaign_soar.png : la campagne d'attaque persistante (agregat
tenant) -> playbook SOAR dedie. Ferme detection -> reponse pour la PERSISTANCE. v4.38.40."""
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


actions = [
    ("open_ticket", "Ouvrir un dossier de campagne", "auto", GREEN),
    ("notify_csirt", "Notifier le CSIRT", "auto", GREEN),
    ("escalate", "Escalader au resp. securite", "needs_approval", AMBER),
    ("isolate_host", "Isoler l'hote de la chaine", "needs_approval", AMBER),
]
rr = ""
y = 194
for kind, desc, decision, col in actions:
    rr += t(646, y, INK, kind, 11, True, "700")
    rr += t(810, y, SUB, desc, 9.6, True)
    rr += t(1010, y, col, decision, 10, True, "700")
    y += 30

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Detection -&gt; reponse : playbook SOAR \u00ab campagne persistante \u00bb", 21, False, "700")}
{t(40, 72, SUB, "Une campagne soutenue (agregat tenant) declenche une reponse dediee, non une detection isolee. L'IA propose, le CODE verifie : actions a effet en 4-eyes.", 10.8)}

{box(48, 106, 560, 268, VIOLET)}
{t(70, 132, VIOLET, "Contexte a l'ingestion (entree)", 12.5, False, "700")}
{t(70, 162, INK, "A chaque detection SENTINEL ingeree :", 11, True, "700")}
{t(70, 184, SUB, "persistentChains = attack-persistence(tenant)", 10.4, True)}
{t(70, 206, SUB, "  &gt;= 2 signaux, ecart &gt;= 24 h, dernier &lt; 7 j", 10.2, True)}
{t(70, 234, INK, "trigger du playbook :", 11, True, "700")}
{t(70, 256, SUB, "kind=incident ET persistentChains &gt; 0", 10.4, True)}
{t(70, 286, SUB, "Agregat tenant, pas un groupe de regle :", 10.2, True)}
{t(70, 302, SUB, "meme mesure que la penalite de scorecard,", 10.2, True)}
{t(70, 318, SUB, "la tuile analyste et la ligne Menace (1 source).", 10.2, True)}
{t(70, 348, SUB, "Sans campagne -&gt; playbook non arme.", 10.2, True)}

{box(624, 106, 512, 268, CYAN)}
{t(646, 132, CYAN, "pb-persistent-campaign (sortie)", 12.5, False, "700")}
{t(646, 166, SUB, "action", 10, True)}
{t(810, 166, SUB, "description", 10, True)}
{t(1010, 166, SUB, "decision", 10, True)}
{rr}
{t(646, 328, SUB, "needs_approval = effet (4-eyes) ; auto = sans effet.", 10.2, True)}
{t(646, 348, SUB, "isolate_host gardee par requireAgent (sinon BLOQUEE).", 10.2, True)}

{box(48, 390, 1088, 86, GREEN)}
{t(70, 416, GREEN, "Boucle persistance fermee, de bout en bout", 12.5, False, "700")}
{t(70, 440, SUB, "moteur (bornes first/last) -&gt; agregat chain_persistence -&gt; penalite scorecard -&gt; tuile analyste -&gt; ligne Menace -&gt; REPONSE SOAR.", 10.4, True)}
{t(70, 460, SUB, "Atteignabilite prouvee : e2e ingestion d'une detection prolongeant la campagne -&gt; run cree. Non-regression : API 443, RLS 19, portail 217. v4.38.40.", 10.2, True)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "persistent_campaign_soar.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
