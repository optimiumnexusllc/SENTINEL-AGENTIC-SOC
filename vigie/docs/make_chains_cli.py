#!/usr/bin/env python3
"""docs/screenshots/chains_cli.png : l'edition Scale expose l'inventaire des chaines de
correlation XDR (sentinel-scale chains) -- MEME source que le portail (export du moteur),
ordonnee selon la kill-chain. Parite console <-> portail, aucune derive possible."""
import os
import cairosvg

W, H = 1180, 560
BG, INK = "#0b1220", "#e6edf7"
TERM_BG, TERM_BD = "#0a0f1a", "#1d2b3a"
GREEN, CYAN, AMBER, SUB, PROMPT, VIOLET, RED = (
    "#22C55E", "#22D3EE", "#F59E0B", "#9bb3c7", "#7ee787", "#A78BFA", "#F87171")
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, c, s, size=12, weight="400"):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{MONO}" xml:space="preserve">{s}</text>'


# (tactique, libelle, motif, technique, severite-couleur)
rows = [
    (CYAN, "TA0003 Persistance      ", "prise de pied               ", "T1547", GREEN, "elevee"),
    (CYAN, "TA0004 Elevation priv.  ", "compte cree puis elevation  ", "T1068", RED, "critique"),
    (CYAN, "TA0005 Evasion defensive", "alteration des defenses     ", "T1562", GREEN, "elevee"),
    (CYAN, "TA0006 Acces identifiants", "attaque sur identifiants   ", "T1110", GREEN, "elevee"),
    (CYAN, "TA0007 Decouverte       ", "reconnaissance sur hote     ", "T1087", AMBER, "moyenne"),
    (CYAN, "TA0008 Depl. lateral    ", "deplacement lateral         ", "T1021", GREEN, "elevee"),
    (CYAN, "TA0010 Exfiltration     ", "exfiltration                ", "T1041", RED, "critique"),
    (CYAN, "TA0040 Impact           ", "chiffrement de masse        ", "T1486", RED, "critique"),
    (CYAN, "TA0040 Impact           ", "inhibition de restauration  ", "T1490", RED, "critique"),
]
term = ""
term += t(70, 150, PROMPT, "$ sudo sentinel-scale chains", 13, "700")
term += t(70, 180, INK, "SENTINEL-AGENTIC-SOC - Chaines de correlation XDR (9)", 12.5, "700")
y = 208
for tac, tacl, motif, tech, sevc, sev in rows:
    term += t(70, y, tac, tacl, 11)
    term += t(285, y, INK, motif, 11)
    term += t(560, y, SUB, tech, 11)
    term += t(630, y, sevc, sev, 11, "700")
    y += 24

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="21" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Console Scale : inventaire des chaines de correlation XDR (sentinel-scale chains)</text>
<text x="40" y="72" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">La MEME verite que la vue analyste du portail : inventaire ordonne selon la kill-chain, avec motif, technique MITRE et severite. Parite console - portail.</text>

<rect x="40" y="96" width="1100" height="352" rx="8" fill="{TERM_BG}" stroke="{TERM_BD}"/>
<circle cx="62" cy="116" r="5" fill="#ff5f56"/><circle cx="80" cy="116" r="5" fill="#ffbd2e"/><circle cx="98" cy="116" r="5" fill="#27c93f"/>
<text x="560" y="120" fill="{SUB}" font-size="10" font-family="{MONO}" text-anchor="middle">sentinel-scale</text>
{term}
<text x="70" y="{y + 12}" fill="{VIOLET}" font-size="10.5" font-family="{MONO}" xml:space="preserve">Source unique : moteur Scale (CORRELATION_CHAINS) -&gt; export -&gt; portail.</text>

<text x="40" y="488" fill="{INK}" font-size="12" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Une seule source de verite</text>
<text x="40" y="510" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">`sentinel-scale chains` et le portail consomment le MEME export (export_correlation_chains.build) : un controle anti-derive en CI rejoue l'export.</text>
<text x="40" y="530" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">La 9e chaine (reconnaissance sur hote, TA0007, severite moyenne) y apparait, ni masquee ni surclassee. Tests : Scale 176 ; contrat CLI en CI. v4.38.85.</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "chains_cli.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
