#!/usr/bin/env python3
"""docs/screenshots/report_seal.png : scellement des instantanes — condensat SHA-256
canonique pose a l'emission, verifie a tout moment, altération detectee."""
import os
import cairosvg

W, H = 1180, 470
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, GREEN, AMBER, VIOLET, RED = "#22D3EE", "#22C55E", "#F59E0B", "#A78BFA", "#F87171"
MONO = "DejaVu Sans Mono,monospace"


def box(x, y, w, h, accent, fill=PANEL):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{accent}"/>'


def t(x, y, col, s, size=12, mono=False, weight="400", anchor="start"):
    fam = MONO if mono else "Inter,Segoe UI,sans-serif"
    return (f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{fam}">{s}</text>')


def arrow(x1, y1, x2, y2, col=CYAN):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="2.2" marker-end="url(#a)"/>'


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
<path d="M0,0 L7,3 L0,6 Z" fill="{CYAN}"/></marker></defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
{t(40, 46, INK, "Instantanes scelles : un historique infalsifiable", 22, False, "700")}
{t(40, 74, SUB, "Un condensat SHA-256 du rapport CANONIQUE (cles triees) est pose a l'emission. Toute alteration en base devient detectable.", 12)}

{box(40, 112, 300, 96, VIOLET)}
{t(60, 138, VIOLET, "A l'emission", 12, False, "700")}
{t(60, 162, SUB, "rapport fige (jsonb)", 10)}
{t(60, 182, SUB, "+ digest = sha256(canonique)", 9.5, True)}
{t(60, 200, GREEN, "scelle une fois, immuable", 10, False, "700")}
{arrow(340, 160, 430, 160)}

{box(430, 112, 320, 96, CYAN)}
{t(450, 138, CYAN, "GET .../{{period}}/verify", 12, True, "700")}
{t(450, 162, SUB, "recalcule le condensat canonique", 10)}
{t(450, 182, SUB, "du rapport STOCKE", 10)}
{t(450, 200, SUB, "et le compare au sceau pose", 10)}

{box(790, 112, 350, 96, GREEN)}
{t(810, 138, GREEN, "intact = true", 13, True, "700")}
{t(810, 164, SUB, "les condensats coincident ->", 10)}
{t(810, 182, SUB, "le rapport archive n'a pas bouge.", 10)}

{box(430, 232, 710, 90, RED)}
{t(450, 258, RED, "Si quelqu'un modifie le rapport en base...", 13, False, "700")}
{t(450, 282, SUB, "le condensat recalcule ne colle plus -> intact = false. L'alteration est DETECTEE (prouve par test e2e :", 10.5)}
{t(450, 300, SUB, "falsification directe du jsonb -> verify renvoie intact=false).", 10.5)}

{box(40, 232, 370, 90, AMBER)}
{t(60, 258, INK, "Canonique = stable", 13, False, "700")}
{t(60, 282, SUB, "jsonb ne garantit pas l'ordre des", 10)}
{t(60, 300, SUB, "cles ; on trie avant de hacher.", 10)}

{box(40, 346, 1100, 84, CYAN)}
{t(64, 374, INK, "Comme le releve de conformite", 14, False, "700")}
{t(64, 400, SUB, "• Module pur seal.ts (canonicalize + sealDigest). Le sceau figure dans la liste et la page d'historique du portail (forme courte, integrale en title).", 11)}
{t(64, 420, SUB, "• Tests : seal.spec (ordre des cles, recursion, sensibilite au contenu) + e2e (sceau present, verify intact, ALTERATION detectee). API 376, RLS 17.", 11)}
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "report_seal.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("ecrit", out, "ok")
