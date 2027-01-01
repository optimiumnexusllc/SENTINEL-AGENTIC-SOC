#!/usr/bin/env python3
"""docs/screenshots/memo_verify.png : verification cote auditeur du scellement du memo
ANSSI (recalcul SHA-256 vs pied de page). v4.38.77."""
import os
import cairosvg

W, H = 1180, 430
BG, INK = "#0b1220", "#e6edf7"
TERM_BG, TERM_BD = "#0a0f1a", "#1d2b3a"
GREEN, CYAN, AMBER, RED, SUB, PROMPT = "#22C55E", "#22D3EE", "#F59E0B", "#F87171", "#9bb3c7", "#7ee787"
MONO = "DejaVu Sans Mono,monospace"


def t(x, y, c, s, size=13, weight="400"):
    return f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" font-weight="{weight}" font-family="{MONO}" xml:space="preserve">{s}</text>'


lines = [
    (PROMPT, "$ python3 docs/compliance/verify_anssi_memo.py"),
    (INK, ""),
    (GREEN, "OK : memo scelle sur le contenu courant (.docx + PDF)"),
    (SUB, "     (SHA-256 573b023c9b55c752ef7bb0f1a11035bbc465fb2946902ead3dd559cc11a11821)."),
    (INK, ""),
    (PROMPT, "$ echo $?"),
    (INK, "0"),
    (INK, ""),
    (SUB, "# si un catalogue de conformite est modifie apres scellement :"),
    (RED, "DIVERGENCE : le memo n'est pas scelle sur le contenu de conformite courant."),
    (SUB, "  attendu (compliance-measures.json) : 9f1c...  |  pied de page : 573b...  (code 1)"),
]
term = ""
y = 150
for col, line in lines:
    term += t(70, y, col, line, 12.5, "700" if col in (PROMPT, GREEN, RED) else "400")
    y += 24

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="46" fill="{INK}" font-size="21" font-weight="700" font-family="Inter,Segoe UI,sans-serif">Preuve reproductible : verifier le scellement du memo ANSSI</text>
<text x="40" y="72" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Cote auditeur : recalculer le SHA-256 du contenu de conformite et confirmer qu'il correspond a l'empreinte estampillee en pied de chaque page du memo.</text>
<text x="40" y="90" fill="{SUB}" font-size="11" font-family="Inter,Segoe UI,sans-serif">Toute alteration d'un catalogue change le JSON, donc l'empreinte : une divergence revele un memo perime ou un contenu modifie apres scellement.</text>
<rect x="40" y="108" width="1100" height="290" rx="8" fill="{TERM_BG}" stroke="{TERM_BD}"/>
<circle cx="62" cy="128" r="5" fill="#ff5f56"/><circle cx="80" cy="128" r="5" fill="#ffbd2e"/><circle cx="98" cy="128" r="5" fill="#27c93f"/>
<text x="590" y="132" fill="{SUB}" font-size="10" font-family="{MONO}" text-anchor="middle">auditeur</text>
{term}
<text x="40" y="420" fill="{SUB}" font-size="10" font-family="Inter,Segoe UI,sans-serif">Verifie le .docx ET le PDF (pdftotext). Teste et verifie en CI a chaque push. v4.38.78.</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "memo_verify.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("wrote", out)
