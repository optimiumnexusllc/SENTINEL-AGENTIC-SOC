#!/usr/bin/env python3
"""Génère docs/screenshots/supplychain.png : chaîne d'attestation des binaires
d'agent (build reproductible -> SBOM + signature + provenance -> vérif hôte).
Fidèle à vigie/scripts/build-binaries.sh et release-vigie.yml. SVG -> PNG."""
import os
import cairosvg

W, H = 1280, 560
BG, PANEL, INK, SUB = "#0b1220", "#111a2e", "#e6edf7", "#9bb3c7"
CYAN, VIOLET, GREEN, AMBER = "#22D3EE", "#7C3AED", "#22C55E", "#F59E0B"


def box(x, y, w, h, title, lines, accent):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{accent}"/>'
    s += f'<text x="{x+18}" y="{y+30}" fill="{INK}" font-size="16" font-weight="700">{title}</text>'
    yy = y + 54
    for ln in lines:
        s += f'<text x="{x+18}" y="{yy}" fill="{SUB}" font-size="12.5">{ln}</text>'
        yy += 21
    return s


def arrow(x1, y, x2, color):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2-12}" y2="{y}" stroke="{color}" stroke-width="2"/>'
            f'<path d="M {x2-12} {y-6} L {x2} {y} L {x2-12} {y+6} Z" fill="{color}"/>')


svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Inter,Segoe UI,sans-serif">
<rect width="{W}" height="{H}" fill="{BG}"/>
<text x="40" y="52" fill="{INK}" font-size="24" font-weight="700">Chaîne d'attestation des binaires d'agent</text>
<text x="40" y="80" fill="{CYAN}" font-size="14">Build reproductible → SBOM + signature keyless + provenance SLSA → admission contraignante (cluster + hôtes)</text>

{box(40, 120, 360, 150, "1 · Build reproductible", ["-trimpath · -buildvcs=false", "-ldflags '-s -w -buildid='", "CGO_ENABLED=0 → statique", "CI : 2 builds, mêmes octets"], CYAN)}
{box(460, 120, 360, 150, "2 · Attestation (release)", ["cosign sign-blob (keyless)", "provenance SLSA (commit→binaire)", "SBOM CycloneDX par binaire", "bundle Sigstore + SHA256SUMS"], VIOLET)}
{box(880, 120, 360, 150, "3 · Admission (contraignante)", ["Kyverno : signature + SLSA + SBOM", "images épinglées @sha256 (vigie-prod)", "hôtes : verify-binary.sh (gate)", "→ rien de non vérifié ne tourne"], GREEN)}

{arrow(400, 195, 460, VIOLET)}
{arrow(820, 195, 880, GREEN)}

<rect x="40" y="320" width="1200" height="150" rx="12" fill="{PANEL}" stroke="#223049"/>
<text x="62" y="352" fill="{SUB}" font-size="13" letter-spacing="1">BINAIRES COUVERTS (empreintes reproductibles)</text>
<text x="62" y="386" fill="{INK}" font-size="14" font-weight="600">vigie-agent</text>
<text x="300" y="386" fill="{CYAN}" font-size="13" font-family="monospace">81cdd95c…93d6ba</text>
<text x="62" y="414" fill="{INK}" font-size="14" font-weight="600">vigie-discover</text>
<text x="300" y="414" fill="{CYAN}" font-size="13" font-family="monospace">53bd6bf5…37bdfa</text>
<text x="62" y="442" fill="{INK}" font-size="14" font-weight="600">vigie-agent-gateway</text>
<text x="300" y="442" fill="{CYAN}" font-size="13" font-family="monospace">4fe5e7ee…79795d04</text>
<text x="720" y="414" fill="{GREEN}" font-size="13">Même chaîne que les images conteneurs — jusqu'aux hôtes.</text>

<text x="40" y="520" fill="{SUB}" font-size="12">OPTIMIUM NEXUS LLC — Vigie · vigie/scripts/build-binaries.sh · release-vigie.yml</text>
</svg>'''

out = os.path.join(os.path.dirname(__file__), "screenshots", "supplychain.png")
cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=out, output_width=W, output_height=H)
print("écrit", out)
