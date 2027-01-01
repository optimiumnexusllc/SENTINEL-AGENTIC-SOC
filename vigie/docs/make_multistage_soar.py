#!/usr/bin/env python3
"""docs/screenshots/multistage_soar.png : la largeur d'attaque arme un playbook SOAR dedie
(pb-multi-stage-campaign), en miroir de la campagne persistante. v4.38.65."""
import os
import cairosvg

W, H = 1180, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, RED, GREEN, AMBER = "#22D3EE", "#F87171", "#22C55E", "#F59E0B"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, a, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{a}"/>'


def t(x, y, c, s, size=12, weight="400", mono=False):
    fam = "DejaVu Sans Mono,monospace" if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{fam}">{esc(s)}</text>')


actions = [
    ("open_ticket", "Ouvrir un dossier de campagne multi-techniques", "auto", GREEN),
    ("notify_csirt", "Notifier le CSIRT (attaque multi-etapes)", "auto", GREEN),
    ("escalate", "Escalader au responsable securite", "approbation 4-eyes", AMBER),
    ("isolate_host", "Isoler l'hote cible par plusieurs techniques", "approbation 4-eyes / agent", AMBER),
]
ry = 214
body = ""
for kind, desc, decision, col in actions:
    body += box(60, ry, 1060, 40, "#24324a", "#0b1220")
    body += f'<rect x="60" y="{ry}" width="3" height="40" fill="{col}"/>'
    body += t(80, ry + 25, INK, kind, 12, "700", True)
    body += t(300, ry + 25, SUB, desc, 11)
    body += t(880, ry + 25, col, decision, 10.5, "700")
    ry += 48

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Reponse SOAR : campagne multi-techniques (pb-multi-stage-campaign)", 20, "700")}
{t(40, 72, SUB, "A l'ingestion, si une entite franchit le seuil de LARGEUR (>= 3 techniques distinctes, controle attack-breadth), la reponse dediee s'arme.", 10.6)}
{t(40, 90, SUB, "En miroir de pb-persistent-campaign (duree). L'IA propose, le code verifie : les actions a effet passent en approbation 4-eyes, le confinement exige un agent.", 10.6)}

{box(40, 150, 1100, 270, CYAN)}
{t(60, 176, CYAN, "Declencheur : multiStageEntities > 0 (agregat tenant, attack-breadth)", 12.5, "700")}
{body}

{box(40, 432, 1100, 54, AMBER)}
{t(60, 458, AMBER, "Sans agent enrole : isolate_host est BLOQUE (jamais executable)", 12, "700")}
{t(60, 478, SUB, "Meme garde que les autres playbooks de confinement. 11e playbook du catalogue (miroir soar-catalog.json synchrone).", 10)}

{box(40, 498, 1100, 54, GREEN)}
{t(60, 522, GREEN, "Largeur ET duree arment chacune leur reponse", 12, "700")}
{t(60, 542, SUB, "attack-breadth -> pb-multi-stage-campaign ; attack-persistence -> pb-persistent-campaign. Meme source SENTINEL. API 493, portail 249. v4.38.65.", 10)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "multistage_soar.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
