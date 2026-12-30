#!/usr/bin/env python3
"""docs/screenshots/reg_pill.png : la liste des incidents fait remonter l'echeance
reglementaire la plus urgente par incident (RGPD art. 33 - 72 h), en texte accessible."""
import os
import cairosvg

W, H = 1180, 440
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


def pill(x, y, col, label):
    w = 10 + len(label) * 6.6
    s = f'<rect x="{x}" y="{y - 13}" width="{w:.0f}" height="19" rx="9" fill="none" stroke="{col}"/>'
    s += t(x + 7, y, col, label, 10.5, False, "600")
    return s, w


# En-tete de colonnes.
cols = [("Reference", 60), ("Severite", 230), ("Statut", 350), ("Donnees perso.", 470), ("Notification", 650)]
head = "".join(t(x, 150, SUB, name, 11, False, "700") for name, x in cols)

# Lignes (avec nature de l'atteinte).
rows = [
    ("INC-2041", "S1", "open", "Oui", "disponibilite", RED, "art. 33 - Notification en retard"),
    ("INC-2037", "S2", "triage", "Oui", "confidentialite", AMBER, "art. 33 - Echeance proche"),
    ("INC-2033", "S2", "open", "Oui", "integrite", SUB, "art. 33 - A notifier"),
    ("INC-2025", "S3", "contained", "Non", None, None, None),
]
body = ""
y = 186
for ref, sev, st, pd, nature, col, label in rows:
    body += t(60, y, INK, ref, 11, True)
    body += t(230, y, INK, sev, 11, True)
    body += t(350, y, INK, st, 11, True)
    body += t(470, y, GREEN if pd == "Oui" else SUB, pd, 11, True)
    if nature:
        nx = 504
        body += f'<rect x="{nx}" y="{y - 12}" width="{10 + len(nature) * 6.2:.0f}" height="18" rx="9" fill="none" stroke="{VIOLET}"/>'
        body += t(nx + 6, y, VIOLET, nature, 9.5, True)
    body += t(650, y, CYAN, "Dossier reglementaire", 10.5)
    if label:
        p, _ = pill(810, y, col, label)
        body += p
    y += 42

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Echeance reglementaire en un coup d'oeil, dans la liste des incidents", 22, False, "700")}
{t(40, 74, SUB, "La liste fait remonter, par incident, l'echeance reglementaire la PLUS urgente (depasse &gt; proche &gt; a venir), reliee au dossier.", 12)}
<rect x="40" y="94" width="1100" height="26" rx="6" fill="#2a1518" stroke="{RED}"/>
{t(54, 111, RED, "\u26a0 Notification reglementaire : 1 en retard \u00b7 1 a echeance proche", 12, False, "700")}
{box(40, 128, 1100, 182, "#24324a")}
{head}
<line x1="56" y1="162" x2="1124" y2="162" stroke="#24324a"/>
{body}

{box(40, 330, 1100, 86, VIOLET)}
{t(64, 358, INK, "Honnete &amp; accessible", 13.5, False, "700")}
{t(64, 382, SUB, "• Donnees reelles de l'API (/incidents/deadlines) : aucune echeance inventee ; serie vide -&gt; aucune pastille.", 11)}
{t(64, 402, SUB, "• Le sens est dans le TEXTE (libelle + phrase lecteur d'ecran avec heures restantes) ; la couleur n'est qu'un renfort (WCAG). Portail 177.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "reg_pill.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
